-- CMS notes on model applications (the applications stay in the registration database)
CREATE TABLE "ApplicationReview" (
    "registrationId" TEXT NOT NULL,
    "notes" TEXT,
    "articleId" TEXT,
    "reviewedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ApplicationReview_pkey" PRIMARY KEY ("registrationId")
);
