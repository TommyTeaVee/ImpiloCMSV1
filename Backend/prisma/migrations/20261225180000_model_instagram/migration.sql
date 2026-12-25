-- Instagram snapshot for model pages (followers, latest posts, photos copied to R2)
ALTER TABLE "ModelProfile" ADD COLUMN "instagramData" JSONB;
ALTER TABLE "ModelProfile" ADD COLUMN "instagramSyncedAt" TIMESTAMP(3);
