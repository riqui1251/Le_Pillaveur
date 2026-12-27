import { MASCOTS } from '@/lib/moods/mascots'

/**
 * Les personnages du hub, à garder pour le hors-ligne (moins de 150 Ko
 * compressés) : tous, car sans réseau le hub montre encore les jeux en ligne,
 * grisés. Importés par le code, aucun manifeste de build ne les liste : sans
 * ceci, les bandes et les affiches s'ouvriraient vides.
 */
export function offlineMascotUrls(): string[] {
  return [...new Set(Object.values(MASCOTS).flatMap(({ front, back }) => (back ? [front, back] : [front])))].sort()
}
