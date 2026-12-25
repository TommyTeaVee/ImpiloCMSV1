-- Model marketing profiles (cover, comp-card stats, booking, socials)
CREATE TABLE "ModelProfile" (
    "articleId" TEXT NOT NULL,
    "coverUrl" TEXT,
    "coverLines" JSONB,
    "location" TEXT,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "stats" JSONB,
    "socials" JSONB,
    "bookingEmail" TEXT,
    "bookingPhone" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ModelProfile_pkey" PRIMARY KEY ("articleId")
);
CREATE INDEX "ModelProfile_featured_sortOrder_idx" ON "ModelProfile"("featured", "sortOrder");
ALTER TABLE "ModelProfile" ADD CONSTRAINT "ModelProfile_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;
