const { sequelize } = require("../config/db");
const { getRecommendationThreshold } = require("../utils/recommendationUtils");
const { sendRecommendationReadyEmail } = require("./emailService");

const select = (sql, replacements) =>
  sequelize.query(sql, { replacements, type: sequelize.Sequelize.QueryTypes.SELECT });

// Emails the team once, the first time a place collects enough recommendations
// and has not joined yet. Never throws: recommending must not fail because of it.
const notifyIfReadyForOutreach = async (placeId) => {
  try {
    const threshold = getRecommendationThreshold();
    const [summary] = await select(
      `
SELECT
  (COUNT(DISTINCT "taggerUserId") + COUNT(DISTINCT "taggerBusinessId"))::int AS "recommenders",
  (ARRAY_AGG("targetName" ORDER BY "createdAt" DESC))[1] AS "name",
  (ARRAY_AGG("targetAddress" ORDER BY "createdAt" DESC))[1] AS "address",
  EXISTS (SELECT 1 FROM "Businesses" b WHERE b."placeId" = :placeId) AS "joined"
FROM "BusinessTaggings"
WHERE "targetPlaceId" = :placeId;
`,
      { placeId },
    );

    if (!summary || summary.joined || summary.recommenders < threshold) return;

    // Claim the notification so two simultaneous recommendations send one email.
    const claimed = await select(
      `
INSERT INTO "BusinessOutreach" ("targetPlaceId", "notifiedAt")
VALUES (:placeId, NOW())
ON CONFLICT ("targetPlaceId") DO UPDATE
  SET "notifiedAt" = NOW(), "updatedAt" = NOW()
  WHERE "BusinessOutreach"."notifiedAt" IS NULL
    AND "BusinessOutreach"."status" = 'new'
RETURNING "targetPlaceId";
`,
      { placeId },
    );
    if (!claimed.length) return;

    let delivered = false;
    try {
      const result = await sendRecommendationReadyEmail({
        name: summary.name,
        address: summary.address,
        recommenders: summary.recommenders,
        threshold,
      });
      delivered = !result.skipped && !result.error;
    } finally {
      // Not sent (for example email is not configured yet): try again later.
      if (!delivered) {
        await sequelize.query(
          'UPDATE "BusinessOutreach" SET "notifiedAt" = NULL WHERE "targetPlaceId" = :placeId;',
          { replacements: { placeId } },
        );
      }
    }
  } catch (error) {
    console.error("Recommendation outreach notification failed:", error.message || error);
  }
};

module.exports = { notifyIfReadyForOutreach };
