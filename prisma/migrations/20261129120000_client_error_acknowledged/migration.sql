-- Plantages cote joueur : acquittement depuis la Supervision (29/11/2026).
-- Date a laquelle l'equipe a marque le defaut corrige. Le journal ne montre
-- que les lignes non acquittees ; une recidive cree une ligne neuve (le
-- dedoublonnage ignore les lignes acquittees), le defaut revient donc de
-- lui-meme. Colonne nullable : aucune ligne existante touchee, rien a
-- rattraper. Aucune donnee personnelle, purgee a 30 jours avec la ligne.

-- AlterTable
ALTER TABLE "ClientError" ADD COLUMN "acknowledgedAt" DATETIME;
