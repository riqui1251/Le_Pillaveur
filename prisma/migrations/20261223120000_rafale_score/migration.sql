-- Classement en ligne de La Rafale (23/12/2026) : le seul jeu local note en
-- points, avec une serie par semaine (jeudi 18 h, heure de Paris).
-- RafaleScore : meilleur score solo d'un compte pour une semaine, une ligne par
-- compte et par semaine. Supprimee avec le compte (cascade), donc avec les
-- invites via le retention-sweep.
-- Table neuve : aucune ligne existante touchee, rien a rattraper (le
-- classement demarre vide). IF NOT EXISTS : rejouable sans risque.

-- CreateTable
CREATE TABLE IF NOT EXISTS "RafaleScore" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "week" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "achievedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RafaleScore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "RafaleScore_userId_week_key" ON "RafaleScore"("userId", "week");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RafaleScore_week_points_idx" ON "RafaleScore"("week", "points");
