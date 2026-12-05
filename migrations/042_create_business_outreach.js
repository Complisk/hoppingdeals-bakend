"use strict";

/**
 * Migration: follow-up tracking for recommended businesses.
 * One row per Google Place that shoppers or businesses have recommended.
 */

module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS "BusinessOutreach" (
        "targetPlaceId" VARCHAR(255) PRIMARY KEY,
        "status" VARCHAR(20) NOT NULL DEFAULT 'new'
          CHECK ("status" IN ('new', 'contacted', 'joined', 'declined')),
        "notes" TEXT,
        "contactedAt" TIMESTAMPTZ,
        "notifiedAt" TIMESTAMPTZ,
        "updatedByUserId" UUID REFERENCES "Users" ("id") ON DELETE SET NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS "BusinessOutreach";');
  },
};
