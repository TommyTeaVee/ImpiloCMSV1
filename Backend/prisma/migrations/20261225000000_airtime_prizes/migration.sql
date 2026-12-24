-- Airtime prizes: reading time, competitions per issue, winners.
CREATE TYPE "CompetitionStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');
CREATE TYPE "PrizeStatus" AS ENUM ('AWAITING_CLAIM', 'CLAIMED', 'SENT', 'FORFEITED');

CREATE TABLE "ReadingTime" (
    "userId" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "pages" INTEGER NOT NULL DEFAULT 0,
    "lastBeatAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReadingTime_pkey" PRIMARY KEY ("userId","issueId","day")
);

CREATE TABLE "Competition" (
    "id" TEXT NOT NULL,
    "issueId" TEXT,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "prizes" JSONB NOT NULL,
    "status" "CompetitionStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Competition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrizeWinner" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "status" "PrizeStatus" NOT NULL DEFAULT 'AWAITING_CLAIM',
    "claimBy" TIMESTAMP(3) NOT NULL,
    "phone" TEXT,
    "phoneLast3" TEXT,
    "network" TEXT,
    "declaredAt" TIMESTAMP(3),
    "showTag" BOOLEAN NOT NULL DEFAULT false,
    "claimedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "sentById" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PrizeWinner_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ReadingTime_issueId_day_idx" ON "ReadingTime"("issueId", "day");
CREATE INDEX "Competition_status_endsAt_idx" ON "Competition"("status", "endsAt");
CREATE UNIQUE INDEX "PrizeWinner_competitionId_category_rank_key" ON "PrizeWinner"("competitionId", "category", "rank");
CREATE INDEX "PrizeWinner_userId_idx" ON "PrizeWinner"("userId");

ALTER TABLE "ReadingTime" ADD CONSTRAINT "ReadingTime_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReadingTime" ADD CONSTRAINT "ReadingTime_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "MagazineIssue"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Competition" ADD CONSTRAINT "Competition_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "MagazineIssue"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PrizeWinner" ADD CONSTRAINT "PrizeWinner_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PrizeWinner" ADD CONSTRAINT "PrizeWinner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PrizeWinner" ADD CONSTRAINT "PrizeWinner_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
