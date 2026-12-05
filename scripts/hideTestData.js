/**
 * Find test accounts and dummy listings before launch, and hide the ones you pick.
 * Nothing is ever deleted: hiding sets the status to "inactive" and writes an
 * undo file.
 *
 *   node scripts/hideTestData.js                          list likely test records
 *   node scripts/hideTestData.js --apply --ids=ID,ID      hide those businesses/users
 *   node scripts/hideTestData.js --restore=FILE           undo a previous run
 *
 * Needs DATABASE_URL. Some test records may be there on purpose, so the list is
 * only a suggestion and --apply never acts without explicit ids.
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Op } = require("sequelize");
const { sequelize } = require("../config/db");
const Business = require("../models/Business");
const User = require("../models/User");
const Promotion = require("../models/Promotion");

const WORDS = /\b(test|testing|tester|demo|dummy|sample|fake|asdf|qwerty|lorem|abc123|xyz)\d*\b/i;
// A whole word of the address ("test", "qa-demo2"), so "greatest@..." is not flagged.
const EMAIL = /(^|[._+@-])(test|testing|tester|demo|dummy|fake|asdf)\d*(?=[._+@-]|$)|@(example\.(com|org|net)|test\.com|mailinator\.com|yopmail\.com)$/i;
const ADDRESS = /^(n\/?a|none|test|address|abc|xyz|123|123 (main|test) (st|street))\.?$/i;

const reasonsFor = (record) => {
  const reasons = [];
  const name = record.name || record.fullName || "";
  if (WORDS.test(name)) reasons.push("test-like name");
  if (EMAIL.test(record.email || "")) reasons.push("test-like email");
  const address = String(record.businessAddress ?? "").trim();
  if (record.businessAddress !== undefined && address) {
    if (ADDRESS.test(address) || address.length < 6) reasons.push("placeholder address");
  }
  return reasons;
};

const list = async () => {
  const businesses = await Business.findAll({ where: { status: "active" } });
  const users = await User.findAll({ where: { status: "active" } });
  let count = 0;
  for (const [label, records] of [["Businesses", businesses], ["Users", users]]) {
    console.log(`\n${label}`);
    for (const record of records) {
      const reasons = reasonsFor(record);
      if (!reasons.length || record.isSuperAdmin || record.roleId) continue;
      count += 1;
      console.log(`  ${record.id}  ${record.name || record.fullName} <${record.email}>  [${reasons.join(", ")}]`);
    }
  }
  console.log(`\n${count} record(s) look like test data. Nothing was changed.`);
};

const hide = async (ids) => {
  const undo = { businesses: [], users: [], promotions: [] };
  await sequelize.transaction(async (transaction) => {
    const businesses = await Business.findAll({ where: { id: { [Op.in]: ids } }, transaction });
    for (const business of businesses) {
      undo.businesses.push({ id: business.id, status: business.status });
      await business.update({ status: "inactive" }, { transaction });
    }
    if (businesses.length) {
      const promotions = await Promotion.findAll({
        where: { businessId: { [Op.in]: businesses.map((b) => b.id) }, status: "active" },
        transaction,
      });
      for (const promotion of promotions) {
        undo.promotions.push({ id: promotion.id, status: promotion.status });
        await promotion.update({ status: "inactive" }, { transaction });
      }
    }
    const users = await User.findAll({
      where: { id: { [Op.in]: ids }, isSuperAdmin: { [Op.not]: true }, roleId: null },
      transaction,
    });
    for (const user of users) {
      undo.users.push({ id: user.id, status: user.status });
      await user.update({ status: "inactive" }, { transaction });
    }
  });

  const file = path.resolve(`hidden-test-data-${Date.now()}.json`);
  fs.writeFileSync(file, JSON.stringify(undo, null, 2));
  console.log(
    `Hid ${undo.businesses.length} business(es), ${undo.users.length} user(s) and ${undo.promotions.length} promotion(s).`,
  );
  console.log(`To undo: node scripts/hideTestData.js --restore="${file}"`);
};

const restore = async (file) => {
  const undo = JSON.parse(fs.readFileSync(file, "utf8"));
  await sequelize.transaction(async (transaction) => {
    for (const [Model, rows] of [
      [Business, undo.businesses],
      [User, undo.users],
      [Promotion, undo.promotions],
    ]) {
      for (const row of rows) {
        await Model.update({ status: row.status }, { where: { id: row.id }, transaction });
      }
    }
  });
  console.log("Restored previous statuses.");
};

const argument = (name) => {
  const found = process.argv.find((value) => value.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : "";
};

const run = async () => {
  if (argument("restore")) return restore(argument("restore"));
  if (process.argv.includes("--apply")) {
    const ids = argument("ids").split(",").map((id) => id.trim()).filter(Boolean);
    if (!ids.length) throw new Error("--apply needs --ids=ID,ID taken from the preview list");
    return hide(ids);
  }
  return list();
};

run()
  .catch((error) => {
    console.error("Failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
