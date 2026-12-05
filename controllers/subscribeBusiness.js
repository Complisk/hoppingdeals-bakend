const BusinessSubscription = require("../models/BusinessSubscription");
const SubscriptionTemplate = require("../models/SubscriptionTemplate");
const stripe = require("../config/stripe");
const Business = require("../models/Business");
const {
  getValidActiveSubscription,
} = require("../utils/businessSubscriptionUtils");
const createSubscriptionCheckout = async (req, res) => {
  const { templateId } = req.body;
  const business = await Business.findByPk(req.business.id);
  const template = await SubscriptionTemplate.findByPk(templateId);

  if (!template || !template.isActive)
    return res.status(404).json({ message: "Invalid subscription plan" });

  // Stripe customer
  if (!business.stripeCustomerId) {
    const customer = await stripe.customers.create({
      email: business.email,
      name: business.name,
    });
    business.stripeCustomerId = customer.id;
    await business.save();
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    customer: business.stripeCustomerId,
    // Shows the "Add promotion code" field, for introductory campaign offers
    // created in the Stripe dashboard.
    allow_promotion_codes: true,
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: { name: template.name },
          unit_amount: template.price * 100,
          recurring: { interval: "month" },
        },
        quantity: template.durationMonths,
      },
    ],
    metadata: {
      businessId: business.id,
      templateId: template.id,
    },
    success_url: `${process.env.FRONTEND_URL}/business/subscription-success`,
    cancel_url: `${process.env.FRONTEND_URL}/business/subscription`,
  });

  res.json({ url: session.url });
};

const getActiveSubscription = async (req, res) => {
  try {
    const subscription = await getValidActiveSubscription(req.business.id, {
      includeTemplate: true,
    });

    res.json(subscription);
  } catch (error) {
    console.error("Error fetching active subscription:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const getSubscriptionHistory = async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const offset = (page - 1) * limit;

  const { rows, count } = await BusinessSubscription.findAndCountAll({
    where: {
      businessId: req.business.id,
    },
    order: [["createdAt", "DESC"]],
    limit,
    offset,
  });

  res.json({
    data: rows,
    pagination: {
      total: count,
      page,
      pages: Math.ceil(count / limit),
    },
  });
};

module.exports = {
  createSubscriptionCheckout,
  getSubscriptionHistory,
  getActiveSubscription,
};
