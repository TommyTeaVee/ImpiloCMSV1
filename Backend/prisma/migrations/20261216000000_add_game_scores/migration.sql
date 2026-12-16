-- Scores reported by the embedded games (Stickman Ninja, RPG Sudoku, RPG Crossword).
CREATE TABLE "GameScore" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "mode" TEXT,
    "score" INTEGER NOT NULL,
    "xp" INTEGER,
    "level" INTEGER,
    "mistakes" INTEGER,
    "durationMs" INTEGER,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameScore_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GameScore_userId_game_runId_key" ON "GameScore"("userId", "game", "runId");
CREATE INDEX "GameScore_game_score_idx" ON "GameScore"("game", "score");
CREATE INDEX "GameScore_game_createdAt_idx" ON "GameScore"("game", "createdAt");

ALTER TABLE "GameScore" ADD CONSTRAINT "GameScore_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
