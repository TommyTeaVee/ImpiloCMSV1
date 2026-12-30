-- Partners: relationships kept after a lead is won, with the promises each side made
CREATE TABLE "Partner" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'COLLABORATOR',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "deal" TEXT NOT NULL DEFAULT 'FREE',
    "amount" TEXT,
    "contactName" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "instagram" TEXT,
    "facebook" TEXT,
    "tiktok" TEXT,
    "notes" TEXT,
    "weGive" JSONB NOT NULL DEFAULT '[]',
    "theyGive" JSONB NOT NULL DEFAULT '[]',
    "stories" JSONB NOT NULL DEFAULT '[]',
    "startedAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "followUpAt" TIMESTAMP(3),
    "enquiryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Partner_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Partner_enquiryId_key" ON "Partner"("enquiryId");
CREATE INDEX "Partner_status_updatedAt_idx" ON "Partner"("status", "updatedAt");
CREATE INDEX "Partner_followUpAt_idx" ON "Partner"("followUpAt");
