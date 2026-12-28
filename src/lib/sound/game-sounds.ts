/**
 * Sons de jeu SYNTHÉTISÉS (WebAudio) — aucun fichier audio, aucun réseau.
 *
 * Tous les sons sont générés par oscillateurs/bruit blanc à la volée : dé qui
 * roule, pas de pion, gorgée, changement de tour, victoire… Le contexte audio
 * n'est créé qu'au premier son (après un geste utilisateur, donc compatible
 * avec les politiques d'autoplay). Coupure persistée dans localStorage.
 */

export type GameSound =
  | 'dice-roll'
  | 'dice-result'
  | 'step'
  | 'drink'
  | 'reveal'
  | 'turn'
  | 'victory'
  | 'wheel'
  | 'hunter'
  | 'tick'
  | 'boom'
  | 'shot'
  | 'correct'
  | 'skip'
  | 'card'
  | 'whoosh'
  | 'pump'
  | 'pop'
  | 'hop'
  | 'thud'
  | 'bump'
  | 'swish'
  | 'knock'
  | 'door'
  | 'bell'
  | 'shutter'
  | 'crunch'
  | 'ice'
  | 'splash'
  | 'slide'
  | 'fall'
  | 'shove'

const MUTE_KEY = 'lp-sound-muted'

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

export function isSoundMuted(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

export function setSoundMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  } catch {
    // stockage indisponible — le réglage ne persiste pas, tant pis
  }
}

/** Note simple : oscillateur + enveloppe (attaque brève, décroissance douce). */
function tone(
  ac: AudioContext,
  opts: { freq: number; at?: number; dur?: number; type?: OscillatorType; gain?: number; slideTo?: number }
) {
  const { freq, at = 0, dur = 0.12, type = 'sine', gain = 0.12, slideTo } = opts
  const t0 = ac.currentTime + at
  const osc = ac.createOscillator()
  const g = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur)
  g.gain.setValueAtTime(0, t0)
  g.gain.linearRampToValueAtTime(gain, t0 + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(g).connect(ac.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

/** Souffle de bruit blanc court (clac de dé, roulement). */
function noiseBurst(ac: AudioContext, opts: { at?: number; dur?: number; gain?: number; freq?: number; slideTo?: number }) {
  const { at = 0, dur = 0.06, gain = 0.1, freq = 1800, slideTo } = opts
  const t0 = ac.currentTime + at
  const length = Math.max(1, Math.floor(ac.sampleRate * dur))
  const buffer = ac.createBuffer(1, length, ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
  const src = ac.createBufferSource()
  src.buffer = buffer
  const filter = ac.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(freq, t0)
  if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(gain, t0)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(filter).connect(g).connect(ac.destination)
  src.start(t0)
}

const PLAYERS: Record<GameSound, (ac: AudioContext) => void> = {
  // Roulement : petites percussions de bruit qui s'accélèrent légèrement.
  'dice-roll': (ac) => {
    for (let i = 0; i < 6; i += 1) noiseBurst(ac, { at: i * 0.11, dur: 0.045, gain: 0.07, freq: 2200 })
  },
  // Clac d'arrêt : impact grave + claquement clair.
  'dice-result': (ac) => {
    noiseBurst(ac, { dur: 0.05, gain: 0.14, freq: 3000 })
    tone(ac, { freq: 190, dur: 0.16, type: 'triangle', gain: 0.18, slideTo: 120 })
  },
  // Tic discret à chaque case franchie.
  step: (ac) => tone(ac, { freq: 700, dur: 0.045, type: 'square', gain: 0.045 }),
  // « Glou » descendant.
  drink: (ac) => {
    tone(ac, { freq: 320, dur: 0.1, type: 'sine', gain: 0.12, slideTo: 180 })
    tone(ac, { freq: 240, at: 0.1, dur: 0.12, type: 'sine', gain: 0.1, slideTo: 130 })
  },
  // Révélation de case : petit sweep montant.
  reveal: (ac) => tone(ac, { freq: 420, dur: 0.16, type: 'sine', gain: 0.09, slideTo: 880 }),
  // Changement de tour : ding doux.
  turn: (ac) => {
    tone(ac, { freq: 660, dur: 0.18, type: 'sine', gain: 0.08 })
    tone(ac, { freq: 990, at: 0.07, dur: 0.22, type: 'sine', gain: 0.06 })
  },
  // Victoire : arpège majeur ascendant.
  victory: (ac) => {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, i) => tone(ac, { freq: f, at: i * 0.13, dur: 0.28, type: 'triangle', gain: 0.1 }))
    tone(ac, { freq: 1318.5, at: 0.55, dur: 0.4, type: 'sine', gain: 0.08 })
  },
  // Roue : tic-tic qui ralentit (~4,3 s, calé sur la rotation de la roue).
  wheel: (ac) => {
    let at = 0
    for (let i = 0; i < 24; i += 1) {
      tone(ac, { freq: 1100, at, dur: 0.03, type: 'square', gain: 0.05 })
      at += 0.04 + i * 0.012
    }
  },
  // Le Chasseur arme son fusil (Loup-Garou) : détonation sourde + deux notes
  // de tension en tierce mineure — LE moment dramatique de la partie.
  hunter: (ac) => {
    noiseBurst(ac, { dur: 0.22, gain: 0.16, freq: 420 })
    tone(ac, { freq: 95, dur: 0.5, type: 'sawtooth', gain: 0.2, slideTo: 42 })
    tone(ac, { freq: 220, at: 0.45, dur: 0.28, type: 'triangle', gain: 0.09 })
    tone(ac, { freq: 261.63, at: 0.78, dur: 0.45, type: 'triangle', gain: 0.12 })
  },
  // Tic sec de la mèche (Patate Chaude) : joué en boucle, il doit rester discret.
  tick: (ac) => tone(ac, { freq: 1500, dur: 0.025, type: 'square', gain: 0.05 }),
  // Explosion : souffle grave + basse qui s'effondre.
  boom: (ac) => {
    noiseBurst(ac, { dur: 0.6, gain: 0.22, freq: 180 })
    tone(ac, { freq: 80, dur: 0.7, type: 'sawtooth', gain: 0.22, slideTo: 30 })
  },
  // Coup de feu du duel : claquement bref, sans traîne qui masquerait le signal suivant.
  shot: (ac) => {
    noiseBurst(ac, { dur: 0.12, gain: 0.2, freq: 2500 })
    tone(ac, { freq: 160, dur: 0.18, type: 'triangle', gain: 0.15, slideTo: 60 })
  },
  // Mot trouvé : deux notes montantes.
  correct: (ac) => {
    tone(ac, { freq: 784, dur: 0.12, type: 'sine', gain: 0.1 })
    tone(ac, { freq: 1175, at: 0.09, dur: 0.18, type: 'sine', gain: 0.09 })
  },
  // Mot passé : bourdon descendant.
  skip: (ac) => tone(ac, { freq: 300, dur: 0.2, type: 'square', gain: 0.06, slideTo: 180 }),
  // Carte abattue (La Rafale).
  card: (ac) => {
    noiseBurst(ac, { dur: 0.07, gain: 0.12, freq: 2600 })
    tone(ac, { freq: 150, dur: 0.1, type: 'sine', gain: 0.14, slideTo: 80 })
  },
  // Patate lancée d'un joueur à l'autre.
  whoosh: (ac) => tone(ac, { freq: 420, dur: 0.18, type: 'sine', gain: 0.05, slideTo: 1200 }),
  // Coup de pompe dans le ballon.
  pump: (ac) => noiseBurst(ac, { dur: 0.09, gain: 0.09, freq: 900 }),
  // Ballon crevé.
  pop: (ac) => {
    noiseBurst(ac, { dur: 0.09, gain: 0.26, freq: 1700 })
    tone(ac, { freq: 700, dur: 0.07, type: 'square', gain: 0.07, slideTo: 160 })
  },
  // Un pion bondit.
  hop: (ac) => tone(ac, { freq: 260, dur: 0.18, type: 'triangle', gain: 0.13, slideTo: 620 }),
  // Quelque chose se pose.
  thud: (ac) => {
    tone(ac, { freq: 150, dur: 0.12, gain: 0.24, slideTo: 70 })
    noiseBurst(ac, { dur: 0.05, gain: 0.12, freq: 700 })
  },
  // Choc mat : un obstacle, une chute.
  bump: (ac) => {
    noiseBurst(ac, { dur: 0.3, gain: 0.24, freq: 420, slideTo: 80 })
    tone(ac, { freq: 120, dur: 0.32, gain: 0.26, slideTo: 38 })
  },
  // Passage rapide.
  swish: (ac) => noiseBurst(ac, { dur: 0.18, gain: 0.09, freq: 600, slideTo: 1900 }),
  // Le joueur toque à la porte, puis la porte lui répond, plus sourde.
  knock: (ac) => {
    tone(ac, { freq: 172, dur: 0.11, gain: 0.36, slideTo: 74 })
    noiseBurst(ac, { dur: 0.05, gain: 0.24, freq: 760 })
  },
  door: (ac) => {
    tone(ac, { freq: 128, dur: 0.12, gain: 0.4, slideTo: 74 })
    noiseBurst(ac, { dur: 0.05, gain: 0.18, freq: 420 })
  },
  // Sonnette de comptoir : réussi, pile dessus.
  bell: (ac) => {
    tone(ac, { freq: 1760, dur: 0.9, gain: 0.09 })
    tone(ac, { freq: 2637, dur: 0.6, gain: 0.045 })
  },
  // Déclencheur d'appareil photo.
  shutter: (ac) => {
    noiseBurst(ac, { dur: 0.03, gain: 0.26, freq: 3200 })
    noiseBurst(ac, { at: 0.07, dur: 0.06, gain: 0.18, freq: 1800 })
  },
  // Cacahuète croquée.
  crunch: (ac) => {
    noiseBurst(ac, { dur: 0.05, gain: 0.2, freq: 2300 })
    tone(ac, { freq: 740, dur: 0.07, type: 'triangle', gain: 0.1, slideTo: 980 })
  },
  // Glaçon.
  ice: (ac) => {
    tone(ac, { freq: 2100, dur: 0.25, gain: 0.08 })
    tone(ac, { freq: 311, dur: 0.25, type: 'sawtooth', gain: 0.035, slideTo: 230 })
  },
  // Plongeon.
  splash: (ac) => {
    noiseBurst(ac, { dur: 0.4, gain: 0.3, freq: 500, slideTo: 1500 })
    tone(ac, { freq: 220, dur: 0.3, gain: 0.18, slideTo: 640 })
  },
  // Longue glissade.
  slide: (ac) => noiseBurst(ac, { dur: 0.7, gain: 0.1, freq: 900, slideTo: 260 }),
  // Chute.
  fall: (ac) => tone(ac, { freq: 700, dur: 0.55, type: 'triangle', gain: 0.1, slideTo: 90 }),
  // Coup de main.
  shove: (ac) => {
    tone(ac, { freq: 210, dur: 0.08, gain: 0.2, slideTo: 120 })
    noiseBurst(ac, { dur: 0.05, gain: 0.12, freq: 1100 })
  },
}

/** Une note par pion, le joueur puis les trois bots, en gamme pentatonique : ensemble, elles sonnent juste. */
const SEAT_NOTES = [523.25, 587.33, 659.25, 783.99]

/** Un pion vient de jouer (La Rafale). */
export function playSeatNote(seat: number) {
  if (isSoundMuted()) return
  const ac = getCtx()
  if (!ac) return
  try {
    tone(ac, { freq: SEAT_NOTES[seat % SEAT_NOTES.length], dur: 0.14, type: 'triangle', gain: 0.11 })
  } catch {
    // l'audio ne doit jamais casser le jeu
  }
}

/** Une note chantée (La Rafale) : `semitones` au-dessus du premier do. */
export function playSungNote(semitones: number) {
  if (isSoundMuted()) return
  const ac = getCtx()
  if (!ac) return
  try {
    const freq = SEAT_NOTES[0] * 2 ** (semitones / 12)
    tone(ac, { freq, dur: 0.26, type: 'triangle', gain: 0.12 })
    tone(ac, { freq: freq * 2, dur: 0.12, gain: 0.03 })
  } catch {
    // l'audio ne doit jamais casser le jeu
  }
}

export type PourSound = {
  /** Le glouglou monte avec le niveau, de 0 à 1. */
  rise: (level: number) => void
  stop: () => void
}

/** Le robinet ouvert (La Rafale) : il coule jusqu'à `stop`. Null si le son est coupé. */
export function startPourSound(): PourSound | null {
  if (isSoundMuted()) return null
  const ac = getCtx()
  if (!ac) return null
  try {
    const buffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
    const src = ac.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const filter = ac.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 1500
    filter.Q.value = 0.5
    const g = ac.createGain()
    g.gain.setValueAtTime(0.0001, ac.currentTime)
    g.gain.setTargetAtTime(0.06, ac.currentTime, 0.05)
    src.connect(filter).connect(g).connect(ac.destination)
    src.start()
    return {
      rise: (level) => tone(ac, { freq: 300 + 500 * level, dur: 0.06, gain: 0.035, slideTo: 340 + 560 * level }),
      stop: () => {
        g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.04)
        src.stop(ac.currentTime + 0.3)
      },
    }
  } catch {
    // l'audio ne doit jamais casser le jeu
    return null
  }
}

export function playGameSound(name: GameSound) {
  if (isSoundMuted()) return
  const ac = getCtx()
  if (!ac) return
  try {
    PLAYERS[name](ac)
  } catch {
    // l'audio ne doit jamais casser le jeu
  }
}
