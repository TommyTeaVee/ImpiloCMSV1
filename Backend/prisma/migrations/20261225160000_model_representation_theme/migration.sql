-- In-house (booked through Impilo) or featured (represented by another agency), the agency, and the portfolio theme
ALTER TABLE "ModelProfile" ADD COLUMN "representation" TEXT NOT NULL DEFAULT 'featured';
ALTER TABLE "ModelProfile" ADD COLUMN "agencyName" TEXT;
ALTER TABLE "ModelProfile" ADD COLUMN "agencyUrl" TEXT;
ALTER TABLE "ModelProfile" ADD COLUMN "agencyEmail" TEXT;
ALTER TABLE "ModelProfile" ADD COLUMN "theme" TEXT;
