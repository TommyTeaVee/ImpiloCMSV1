-- New enum values on their own, so the next migration can use them.
ALTER TYPE "CommentStatus" ADD VALUE IF NOT EXISTS 'PENDING' BEFORE 'VISIBLE';
ALTER TYPE "MagazinePageType" ADD VALUE IF NOT EXISTS 'READERS_DIGEST';
