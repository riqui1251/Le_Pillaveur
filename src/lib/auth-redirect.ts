/**
 * Destination après connexion — module PUR, partagé par le formulaire de
 * connexion (AuthForm) et la route de retour OAuth, qui redirige elle-même.
 */

/** Sans autre destination, une connexion mène aux jeux. */
export const AUTH_HOME = '/jeux'

/**
 * Le paramètre ?redirect= est le SEUL indice de ce qui a fait venir le
 * visiteur : une invitation y met /jeux?join=XXXXXX, la porte d'un jeu en
 * ligne /games/<jeu>, et le middleware y recopie la page protégée qu'on a
 * tenté d'ouvrir.
 *
 * Un compte fraîchement créé naît en mode LOCAL côté serveur : le visiteur
 * attendu à une table EN LIGNE s'inscrivait puis se retrouvait devant la
 * version locale du jeu. On pose donc le mode en ligne dès l'inscription quand
 * la destination est celle d'une table. La page des jeux, elle, ne dit rien :
 * on y choisit sa façon de jouer sur l'affiche de chaque jeu.
 */
export function impliesOnlineMode(redirect: string): boolean {
  const [path, query = ''] = redirect.split('?')
  return query.includes('join=') || path.startsWith('/games/')
}

/** Chemin interne sans préfixe de langue ; la page des jeux pour tout le reste. */
export function safeAuthRedirect(path: string | null | undefined): string {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return AUTH_HOME
  if (path.startsWith('/compte')) return AUTH_HOME
  return path
}
