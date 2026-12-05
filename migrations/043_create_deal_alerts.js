"use strict";

/**
 * Migration: shopper email alerts for new deals in a chosen city.
 */

module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS "DealAlertSubscriptions" (
        "userId" UUID PRIMARY KEY REFERENCES "Users" ("id") ON DELETE CASCADE,
        "city" VARCHAR(150) NOT NULL,
        "stateCode" VARCHAR(10),
        "stateName" VARCHAR(150),
        "countryCode" VARCHAR(5),
        "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
        "lastSentAt" TIMESTAMPTZ,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // Remembers what each shopper was already told about, so nothing repeats.
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS "DealAlertDeliveries" (
        "userId" UUID NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
        "promotionId" UUID NOT NULL REFERENCES "Promotions" ("id") ON DELETE CASCADE,
        "sentAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY ("userId", "promotionId")
      );
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS "DealAlertDeliveries";');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS "DealAlertSubscriptions";');
  },
};
