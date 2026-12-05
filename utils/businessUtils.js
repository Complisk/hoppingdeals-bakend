const ONLINE_BUSINESS_TYPE = "online-ecommerce";

// Written as a string so Postgres and JavaScript apply the same rule: an
// address of just "online", "online only", "online business" and the like.
const ONLINE_ADDRESS_PATTERN =
  "^\\s*online(\\s+(only|business|store|shop))?\\s*\\.?\\s*$";
const ONLINE_ADDRESS_REGEX = new RegExp(ONLINE_ADDRESS_PATTERN, "i");

const isOnlineBusiness = (business) =>
  business?.businessType === ONLINE_BUSINESS_TYPE ||
  ONLINE_ADDRESS_REGEX.test(String(business?.businessAddress || ""));

// { lat, lng } when both are usable map coordinates, otherwise nulls.
// (0, 0) is what a failed lookup usually leaves behind, so it is rejected.
const toMapCoordinates = (lat, lng) => {
  const empty = { lat: null, lng: null };
  if (lat === null || lat === undefined || lat === "") return empty;
  if (lng === null || lng === undefined || lng === "") return empty;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return empty;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return empty;
  if (latitude === 0 && longitude === 0) return empty;
  return { lat: latitude, lng: longitude };
};

module.exports = {
  ONLINE_BUSINESS_TYPE,
  ONLINE_ADDRESS_PATTERN,
  isOnlineBusiness,
  toMapCoordinates,
};
