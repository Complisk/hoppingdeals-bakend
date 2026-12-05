const { sequelize } = require("../config/db");
const {
  runDealAlerts,
  readUnsubscribeToken,
} = require("../services/dealAlertService");

const clean = (value, max) => String(value ?? "").trim().slice(0, max);

const readSubscription = async (userId) => {
  const [row] = await sequelize.query(
    `
SELECT "city", "stateCode", "stateName", "countryCode", "enabled", "lastSentAt"
FROM "DealAlertSubscriptions"
WHERE "userId" = :userId;
`,
    { replacements: { userId }, type: sequelize.Sequelize.QueryTypes.SELECT },
  );
  return row || null;
};

const fail = (res, label, error) => {
  console.error(`${label}:`, error);
  return res.status(500).json({ success: false, message: "Internal server error" });
};

// @desc    Current shopper's deal alert settings
// @route   GET /api/users/deal-alerts
// @access  Private (User)
const getMyDealAlerts = async (req, res) => {
  try {
    return res.json({ success: true, data: await readSubscription(req.user.id) });
  } catch (error) {
    return fail(res, "Get deal alerts error", error);
  }
};

// @desc    Turn deal alerts on or off for a city
// @route   PUT /api/users/deal-alerts
// @access  Private (User)
const saveMyDealAlerts = async (req, res) => {
  try {
    const enabled = req.body?.enabled !== false;
    const city = clean(req.body?.city, 150);

    if (!enabled) {
      await sequelize.query(
        'UPDATE "DealAlertSubscriptions" SET "enabled" = FALSE, "updatedAt" = NOW() WHERE "userId" = :userId;',
        { replacements: { userId: req.user.id } },
      );
      return res.json({ success: true, data: await readSubscription(req.user.id) });
    }

    if (!city) {
      return res.status(400).json({ success: false, message: "Choose a city for deal alerts" });
    }

    await sequelize.query(
      `
INSERT INTO "DealAlertSubscriptions" ("userId", "city", "stateCode", "stateName", "countryCode", "enabled")
VALUES (:userId, :city, :stateCode, :stateName, :countryCode, TRUE)
ON CONFLICT ("userId") DO UPDATE SET
  "city" = EXCLUDED."city",
  "stateCode" = EXCLUDED."stateCode",
  "stateName" = EXCLUDED."stateName",
  "countryCode" = EXCLUDED."countryCode",
  "enabled" = TRUE,
  "updatedAt" = NOW();
`,
      {
        replacements: {
          userId: req.user.id,
          city,
          stateCode: clean(req.body?.stateCode, 10).toUpperCase() || null,
          stateName: clean(req.body?.stateName, 150) || null,
          countryCode: clean(req.body?.countryCode, 5).toUpperCase() || null,
        },
      },
    );

    return res.json({ success: true, data: await readSubscription(req.user.id) });
  } catch (error) {
    return fail(res, "Save deal alerts error", error);
  }
};

// @desc    Stop deal alerts from the link inside an email
// @route   POST /api/deal-alerts/unsubscribe
// @access  Public (signed token)
const unsubscribeDealAlerts = async (req, res) => {
  try {
    const userId = readUnsubscribeToken(req.body?.token);
    if (!userId) {
      return res.status(400).json({ success: false, message: "This unsubscribe link is not valid" });
    }
    await sequelize.query(
      'UPDATE "DealAlertSubscriptions" SET "enabled" = FALSE, "updatedAt" = NOW() WHERE "userId" = :userId;',
      { replacements: { userId } },
    );
    return res.json({ success: true, message: "Deal alerts are turned off" });
  } catch (error) {
    return fail(res, "Unsubscribe deal alerts error", error);
  }
};

// @desc    Send pending alerts. For hosts without long-running timers (Vercel Cron).
// @route   GET /api/jobs/deal-alerts
// @access  Private (Authorization: Bearer CRON_SECRET)
const runDealAlertJob = async (req, res) => {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret) {
      return res.status(503).json({ success: false, message: "CRON_SECRET is not configured" });
    }
    if (req.headers.authorization !== `Bearer ${secret}`) {
      return res.status(401).json({ success: false, message: "Not authorized" });
    }
    return res.json({ success: true, data: await runDealAlerts() });
  } catch (error) {
    return fail(res, "Deal alert job error", error);
  }
};

module.exports = {
  getMyDealAlerts,
  saveMyDealAlerts,
  unsubscribeDealAlerts,
  runDealAlertJob,
};
