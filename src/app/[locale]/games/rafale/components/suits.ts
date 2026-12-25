import type { RafaleSuit } from '@/lib/rafale/rounds'

/** Enseignes en tracés : les caractères ♥ ♠ deviennent des émojis sur certains téléphones, en couleur et à la mauvaise taille. */
export const SUIT_PATHS: Readonly<Record<RafaleSuit, string>> = {
  heart: 'M12 21C5 15.5 2 12 2 8.2 2 5.2 4.3 3 7 3c2 0 3.8 1.1 5 3 1.2-1.9 3-3 5-3 2.7 0 5 2.2 5 5.2 0 3.8-3 7.3-10 12.8z',
  diamond: 'M12 1.5 20.2 12 12 22.5 3.8 12z',
  spade:
    'M12 2c1 3.5 9 7 9 12.2 0 2.7-2 4.6-4.4 4.6-1.5 0-2.8-.7-3.6-1.9.2 2 .9 3.6 2.2 5.1H8.8c1.3-1.5 2-3.1 2.2-5.1-.8 1.2-2.1 1.9-3.6 1.9C5 18.8 3 16.9 3 14.2 3 9 11 5.5 12 2z',
  club: 'M12 2.2a4.7 4.7 0 0 1 4.3 6.7 4.7 4.7 0 1 1-3.3 8.1c.2 2 .9 3.5 2.2 5H8.8c1.3-1.5 2-3 2.2-5a4.7 4.7 0 1 1-3.3-8.1A4.7 4.7 0 0 1 12 2.2z',
}
