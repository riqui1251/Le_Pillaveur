-- Le « coin » du joueur (29/12/2026).
-- User.cornerJson : étagère, papier peint, succès accrochés, tenues rangées.
-- Null tant que le joueur n'y a rien changé : son coin s'affiche alors avec les
-- réglages par défaut. Rien à rattraper.
-- CornerNote : petit mot tout prêt (un code, jamais de texte libre) laissé sur
-- le comptoir d'un autre joueur ; un seul par auteur et par coin. Supprimé avec
-- l'un ou l'autre compte (cascade), et au bout de 30 jours (retention-sweep).

-- AlterTable
ALTER TABLE "User" ADD COLUMN "cornerJson" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "CornerNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CornerNote_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CornerNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CornerNote_ownerId_authorId_key" ON "CornerNote"("ownerId", "authorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CornerNote_authorId_idx" ON "CornerNote"("authorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CornerNote_createdAt_idx" ON "CornerNote"("createdAt");
