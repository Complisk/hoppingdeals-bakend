// Rules for how long a campaign may run and when it may be scheduled. The web app
// mirrors these in src/lib/campaignSchedule.ts.

const CAMPAIGN_DAYS_PER_MONTH = 30;
const INVALID_CAMPAIGN_WINDOW_CODE = "INVALID_CAMPAIGN_WINDOW";

const getDurationDays = (durationMonths) =>
  Math.max(1, Number(durationMonths || 1)) * CAMPAIGN_DAYS_PER_MONTH;

const toUtcDay = (dateOnly) => {
  const [year, month, day] = String(dateOnly).slice(0, 10).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
};

/** Calendar days between two YYYY-MM-DD values. */
const daysBetween = (from, to) =>
  Math.round((toUtcDay(to) - toUtcDay(from)) / 86_400_000);

/** Today's date (YYYY-MM-DD) where the campaign is being scheduled. */
const todayInTimezone = (timezone, now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone || "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

const windowError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = INVALID_CAMPAIGN_WINDOW_CODE;
  return error;
};

/** The end of a campaign must come after its start. */
const ensureDateOrder = (schedulePayload) => {
  if (
    !schedulePayload?.scheduleStartAt ||
    !schedulePayload?.scheduleEndAt ||
    schedulePayload.scheduleStartAt >= schedulePayload.scheduleEndAt
  ) {
    throw windowError("The campaign end must be later than its start.");
  }
};

const ensureCampaignWindow = ({
  schedulePayload,
  durationDays = CAMPAIGN_DAYS_PER_MONTH,
  planEndDate = null,
  checkStartNotPast = true,
  now = new Date(),
}) => {
  ensureDateOrder(schedulePayload);
  const { runDate, stopDate, scheduleTimezone } = schedulePayload;

  if (checkStartNotPast && daysBetween(todayInTimezone(scheduleTimezone, now), runDate) < 0) {
    throw windowError("The promotion start date cannot be in the past.");
  }

  if (daysBetween(runDate, stopDate) > durationDays) {
    throw windowError(`A campaign can run for up to ${durationDays} days.`);
  }

  if (planEndDate) {
    const planEnd = new Date(planEndDate);
    if (!Number.isNaN(planEnd.getTime())) {
      const planEndDay = planEnd.toISOString().slice(0, 10);
      if (daysBetween(planEndDay, stopDate) > 0) {
        throw windowError(
          `Your campaign plan ends on ${planEndDay}. Choose an end date on or before then.`,
        );
      }
    }
  }
};

module.exports = {
  CAMPAIGN_DAYS_PER_MONTH,
  INVALID_CAMPAIGN_WINDOW_CODE,
  getDurationDays,
  daysBetween,
  todayInTimezone,
  ensureDateOrder,
  ensureCampaignWindow,
};
