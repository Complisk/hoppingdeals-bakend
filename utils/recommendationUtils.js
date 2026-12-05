// Rules for turning shopper recommendations into business outreach.

const DEFAULT_THRESHOLD = 3;

// Statuses an admin can set. "joined" is also reported automatically once a
// business registers with the recommended Google Place ID.
const OUTREACH_STATUSES = ["new", "contacted", "joined", "declined"];

const getRecommendationThreshold = () => {
  const parsed = parseInt(process.env.RECOMMENDATION_THRESHOLD, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_THRESHOLD;
};

module.exports = {
  DEFAULT_THRESHOLD,
  OUTREACH_STATUSES,
  getRecommendationThreshold,
};
