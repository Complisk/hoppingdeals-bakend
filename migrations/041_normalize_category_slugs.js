"use strict";

// Rewrites legacy category spellings (e.g. "coffee-tea") to the canonical slug
// on businesses and promotions. Only rows that actually change are updated.

const { normalizeCategoryList } = require("../utils/categoryUtils");

const normalizeTable = async (sequelize, table, writeValue) => {
  const [rows] = await sequelize.query(`SELECT id, categories FROM "${table}"`);
  let changed = 0;

  for (const row of rows) {
    if (!Array.isArray(row.categories)) continue;
    const next = normalizeCategoryList(row.categories);
    if (JSON.stringify(next) === JSON.stringify(row.categories)) continue;

    const { value, cast } = writeValue(next);
    await sequelize.query(
      `UPDATE "${table}" SET categories = ${cast} WHERE id = :id`,
      { replacements: { id: row.id, value } },
    );
    changed += 1;
  }

  console.log(`[MIGRATION] ${table}: normalized categories on ${changed} row(s)`);
};

module.exports = {
  up: async (queryInterface) => {
    const { sequelize } = queryInterface;

    await normalizeTable(sequelize, "Businesses", (list) => ({
      value: JSON.stringify(list),
      cast: "CAST(:value AS jsonb)",
    }));

    await normalizeTable(sequelize, "Promotions", (list) => ({
      // Postgres array literal; slugs never contain quotes or backslashes.
      value: `{${list.map((slug) => `"${slug.replace(/["\\]/g, "")}"`).join(",")}}`,
      cast: "CAST(:value AS varchar[])",
    }));
  },

  // The old spellings carried no extra information, so there is nothing to restore.
  down: async () => {},
};
