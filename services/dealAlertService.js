const jwt = require("jsonwebtoken");
const { sequelize } = require("../config/db");
const { sendDealAlertEmail } = require("./emailService");

const MAX_DEALS_PER_EMAIL = 10;
const TOKEN_PURPOSE = "deal-alerts";

const select = (sql, replacements) =>
  sequelize.query(sql, { replacements, type: sequelize.Sequelize.QueryTypes.SELECT });

// Signed with a secret of its own so an unsubscribe link can never log anyone in.
const unsubscribeSecret = () => `${process.env.JWT_SECRET}:${TOKEN_PURPOSE}`;

const createUnsubscribeToken = (userId) =>
  jwt.sign({ sub: userId, purpose: TOKEN_PURPOSE }, unsubscribeSecret());

const readUnsubscribeToken = (token) => {
  try {
    const payload = jwt.verify(String(token || ""), unsubscribeSecret());
    return payload?.purpose === TOKEN_PURPOSE ? payload.sub : null;
  } catch {
    return null;
  }
};

const siteUrl = () =>
  String(process.env.FRONTEND_URL || "https://www.hoppingdeals.world").replace(/\/+$/, "");

// Active deals aimed at the shopper's city (or whole state) they have not been sent.
const findNewDeals = (subscription) =>
  select(
    `
SELECT p."id", p."createdAt", b."name" AS "businessName"
FROM "Promotions" p
LEFT JOIN "Businesses" b ON b."id" = p."businessId"
WHERE p."status" = 'active'
  AND (
    p."scheduleEnabled" IS NOT TRUE
    OR (
      (p."scheduleStartAt" IS NULL OR p."scheduleStartAt" <= NOW())
      AND (p."scheduleEndAt" IS NULL OR p."scheduleEndAt" > NOW())
    )
  )
  AND EXISTS (
    SELECT 1 FROM "PromotionLocations" l
    WHERE l."promotionId" = p."id"
      AND (
        (
          l."type" = 'city'
          AND LOWER(l."city_name") = LOWER(:city)
          AND (:stateCode = '' OR COALESCE(l."state_code", '') = '' OR UPPER(l."state_code") = :stateCode)
        )
        OR (l."type" = 'state' AND :stateCode <> '' AND UPPER(l."state_code") = :stateCode)
      )
  )
  AND NOT EXISTS (
    SELECT 1 FROM "DealAlertDeliveries" d
    WHERE d."userId" = :userId AND d."promotionId" = p."id"
  )
ORDER BY p."createdAt" DESC
LIMIT ${MAX_DEALS_PER_EMAIL};
`,
    {
      userId: subscription.userId,
      city: subscription.city,
      stateCode: String(subscription.stateCode || "").toUpperCase(),
    },
  );

const recordDeliveries = async (userId, deals) => {
  for (const deal of deals) {
    await sequelize.query(
      `
INSERT INTO "DealAlertDeliveries" ("userId", "promotionId")
VALUES (:userId, :promotionId)
ON CONFLICT DO NOTHING;
`,
      { replacements: { userId, promotionId: deal.id } },
    );
  }
  await sequelize.query(
    'UPDATE "DealAlertSubscriptions" SET "lastSentAt" = NOW() WHERE "userId" = :userId;',
    { replacements: { userId } },
  );
};

const runDealAlerts = async () => {
  const summary = { subscribers: 0, sent: 0, skipped: 0, failed: 0 };
  const subscriptions = await select(`
SELECT s."userId", s."city", s."stateCode", u."email", u."fullName"
FROM "DealAlertSubscriptions" s
JOIN "Users" u ON u."id" = s."userId"
WHERE s."enabled" = TRUE AND u."status" = 'active';
`);
  summary.subscribers = subscriptions.length;

  for (const subscription of subscriptions) {
    try {
      const deals = await findNewDeals(subscription);
      if (!deals.length) continue;

      const token = createUnsubscribeToken(subscription.userId);
      const result = await sendDealAlertEmail({
        to: subscription.email,
        name: subscription.fullName,
        city: subscription.city,
        deals: deals.map((deal) => ({
          businessName: deal.businessName || "A local business",
          url: `${siteUrl()}/promotion/${deal.id}`,
        })),
        unsubscribeUrl: `${siteUrl()}/deal-alerts/unsubscribe?token=${encodeURIComponent(token)}`,
      });

      if (result.skipped) {
        summary.skipped += 1;
      } else if (result.error) {
        summary.failed += 1;
        console.error(`Deal alert email rejected: ${result.error}`);
      } else {
        await recordDeliveries(subscription.userId, deals);
        summary.sent += 1;
      }
    } catch (error) {
      summary.failed += 1;
      console.error("Deal alert failed:", error.message || error);
    }
  }

  return summary;
};

module.exports = {
  runDealAlerts,
  findNewDeals,
  createUnsubscribeToken,
  readUnsubscribeToken,
};
