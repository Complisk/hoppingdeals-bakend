const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();

const {
  unsubscribeDealAlerts,
  runDealAlertJob,
} = require("../controllers/dealAlertController");

const unsubscribeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30 });

router.post("/deal-alerts/unsubscribe", unsubscribeLimiter, unsubscribeDealAlerts);
router.get("/jobs/deal-alerts", runDealAlertJob);

module.exports = router;
