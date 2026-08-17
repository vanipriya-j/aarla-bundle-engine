-- CreateTable
CREATE TABLE "BundleEngineSettings" (
    "shop" TEXT NOT NULL PRIMARY KEY,
    "discountId" TEXT,
    "functionHandle" TEXT NOT NULL DEFAULT 'aarla-bundle-discount',
    "recipesJson" TEXT NOT NULL DEFAULT '{"bundles":{}}',
    "lastSyncedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
