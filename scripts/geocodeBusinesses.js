/**
 * Fill in map coordinates for businesses that have a street address but no pin
 * (typically addresses typed by hand at registration).
 *
 *   node scripts/geocodeBusinesses.js           preview only, writes nothing
 *   node scripts/geocodeBusinesses.js --apply   save the coordinates
 *
 * Needs DATABASE_URL and GOOGLE_MAPS_SERVER_KEY (a key with the Geocoding API
 * enabled and no HTTP-referrer restriction).
 */
require("dotenv").config();
const axios = require("axios");
const { sequelize } = require("../config/db");
const Business = require("../models/Business");
const { isOnlineBusiness, toMapCoordinates } = require("../utils/businessUtils");

const apply = process.argv.includes("--apply");

const geocode = async (address, key) => {
  const { data } = await axios.get(
    "https://maps.googleapis.com/maps/api/geocode/json",
    { params: { address, components: "country:US", key }, timeout: 10000 },
  );
  if (data.status === "ZERO_RESULTS") return null;
  if (data.status !== "OK") {
    throw new Error(`${data.status} ${data.error_message || ""}`.trim());
  }
  const best = data.results[0];
  // A match on only the country or state would put the pin somewhere random.
  const vague = ["country", "administrative_area_level_1"];
  if (best.types.some((type) => vague.includes(type))) return null;
  return best.geometry.location;
};

const run = async () => {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key) throw new Error("GOOGLE_MAPS_SERVER_KEY is not set");

  const businesses = await Business.findAll({ where: { status: "active" } });
  const missing = businesses.filter(
    (b) =>
      !isOnlineBusiness(b) &&
      String(b.businessAddress || "").trim() &&
      toMapCoordinates(b.lat, b.lng).lat === null,
  );
  console.log(`${missing.length} business(es) have an address but no map pin.`);

  let found = 0;
  for (const business of missing) {
    const location = await geocode(business.businessAddress, key);
    if (!location) {
      console.log(`- ${business.name}: no confident match for "${business.businessAddress}"`);
      continue;
    }
    found += 1;
    console.log(`+ ${business.name}: ${location.lat}, ${location.lng}`);
    if (apply) {
      await business.update({
        lat: location.lat,
        lng: location.lng,
        coordinates: { type: "Point", coordinates: [location.lng, location.lat] },
      });
    }
  }

  console.log(
    apply
      ? `Saved coordinates for ${found} business(es).`
      : `Preview only: ${found} would be updated. Re-run with --apply to save.`,
  );
};

run()
  .catch((error) => {
    console.error("Geocoding failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
