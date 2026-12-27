import type { EnginePlayer } from '@/lib/petit-buveur/engine'
import type { PawnLook } from '@/lib/pawns/look'
import { tvFitBox, tvLines } from '../tv-fit'

/**
 * Ce que l'écran TV du Petit Buveur affiche, déjà calé sur la chronologie du
 * téléphone (positions et gorgées AFFICHÉES, carte seulement une fois le pion
 * posé…). Rempli par la partie en ligne (état du moteur) comme par la partie
 * locale diffusée (payload du téléphone) : le rendu ne lit que ce modèle.
 */

export type TvPbPlayer = {
  id: string
  name: string
  /** Rang dans l'ordre de jeu : couleur stable de l'anneau du pion. */
  index: number
  /** Pion du joueur, le même que sur les téléphones de la table. */
  look: PawnLook
  /** Initiale posée sur le pion quand un autre joueur a choisi le même. */
  initial?: string
  /** Case affichée (0..29) : le pion marche, l'état a déjà sauté. */
  position: number
  /** Gorgées affichées : celles d'un effet pas encore joué à l'écran en sont retirées. */
  drinks: number
}

export type TvPbEffectKind = 'protection' | 'curse' | 'chain' | 'skip' | 'anchor' | 'mirror'

export type TvPbEffect = {
  id: string
  kind: TvPbEffectKind
  playerId: string
  /** Partenaire d'une chaîne ou cible d'un miroir. */
  partnerId?: string
  /** Tours restants, tels que le téléphone les affiche. */
  remaining: number
}

export type TvPbChange = { playerId: string; drinks: number; from: number; to: number }

/** Carte de la dernière case jouée, persistante jusqu'au lancer suivant (comme au téléphone). */
export type TvPbCard = {
  /** Change à chaque nouvelle case : rejoue le retournement. */
  key: string
  caseType: string
  title: string
  /** Case (1..30) où l'acteur est tombé. */
  caseNumber: number | null
  dice: number | null
  /** Texte du défi, ou consigne de la case. */
  detail: string | null
  changes: TvPbChange[]
  /** Verdict, choix, notes du moteur : ce que les gorgées et positions ne disent pas. */
  lines: string[]
  /** « Aucun dégât — sauvé ! » */
  nothing: boolean
  /** Joueur visé, montré à part quand la case ne l'a ni fait boire ni bouger (protection, malédiction…). */
  targetId?: string | null
}

export type TvPbWaiting =
  | { kind: 'choice'; name: string }
  | { kind: 'verdict'; judge: string; target: string }
  | { kind: 'side'; name: string; deadlineAt: number | null }

/** Case en attente d'une décision : visible par toute la table, avec qui doit décider. */
export type TvPbPending = {
  caseType: string
  title: string
  detail: string | null
  targetId: string | null
  waiting: TvPbWaiting
  /** Pictogramme à la place de celui de la case, quand le téléphone la garde cachée (choix de cible, duel). */
  icon?: string
  /** Ce que le téléphone affiche à la place de l'attente : tirage en cours, puis son résultat. */
  status?: { text: string; rolling: boolean; die?: number | null } | null
}

export type TvPbScreenModel = {
  /** Ordre de jeu. */
  players: TvPbPlayer[]
  /** Joueur que le téléphone montre « au tour » (l'acteur tant que son pion marche). */
  turnPlayerId: string | null
  turnCount: number | null
  effects: TvPbEffect[]
  card: TvPbCard | null
  pending: TvPbPending | null
  /** Lancer déjà lu à l'écran, pendant que le pion marche vers sa case. */
  roll: { playerId: string; value: number } | null
  /** Joueur attendu quand rien d'autre n'est à montrer. */
  waitingName: string | null
  /** Joueurs partis, en attente de leur retour avant remplacement par un bot. */
  absents: { name: string; endsAt: number }[]
  soft: boolean
}

/** Effets en cours de chaque joueur, dans l'ordre du téléphone (puis le miroir, que la liste locale montre). */
export function engineEffects(
  players: readonly Pick<
    EnginePlayer,
    | 'id'
    | 'protected'
    | 'protectionTurnsLeft'
    | 'cursed'
    | 'linkedTo'
    | 'linkedTurns'
    | 'skipNextTurn'
    | 'anchored'
    | 'mirrorDrinkTargetId'
    | 'mirrorDrinkTurns'
  >[]
): TvPbEffect[] {
  const out: TvPbEffect[] = []
  for (const p of players) {
    if (p.protected && (p.protectionTurnsLeft ?? 0) > 0) {
      out.push({ id: `prot-${p.id}`, kind: 'protection', playerId: p.id, remaining: p.protectionTurnsLeft ?? 1 })
    }
    if (p.cursed > 0) out.push({ id: `curse-${p.id}`, kind: 'curse', playerId: p.id, remaining: p.cursed })
    if (p.linkedTo && (p.linkedTurns ?? 0) > 0) {
      out.push({ id: `link-${p.id}`, kind: 'chain', playerId: p.id, partnerId: p.linkedTo, remaining: p.linkedTurns ?? 1 })
    }
    if (p.skipNextTurn) out.push({ id: `skip-${p.id}`, kind: 'skip', playerId: p.id, remaining: 1 })
    if (p.anchored) out.push({ id: `anchor-${p.id}`, kind: 'anchor', playerId: p.id, remaining: 1 })
    if (p.mirrorDrinkTargetId && (p.mirrorDrinkTurns ?? 0) > 0) {
      out.push({
        id: `mirror-${p.id}`,
        kind: 'mirror',
        playerId: p.id,
        partnerId: p.mirrorDrinkTargetId,
        remaining: p.mirrorDrinkTurns ?? 1,
      })
    }
  }
  return out
}

/** Clé de titre sous `games.petit-buveur.game.effects`. */
export const EFFECT_TITLE_KEY: Record<TvPbEffectKind, string> = {
  protection: 'protection',
  curse: 'curse',
  chain: 'chain',
  skip: 'skipTurn',
  anchor: 'anchor',
  mirror: 'mirror',
}

/** Intérieur utile d'une case du plateau (5 rem, moins son trait et sa marge). */
export const CELL_INNER_REM = 4.5
/** Écart entre deux pions d'une même case. */
export const PAWN_GAP_REM = 0.125
/** Hauteur de la ligne « +N » sous les pions d'une case bondée (text-lg leading-none). */
export const PAWN_OVERFLOW_REM = 1.125

/**
 * Taille des pions (rem), colonnes et pions dessinés dans une case, selon le
 * nombre de pions qui s'y trouvent : au départ, toute la table partage la
 * case 1 (jusqu'à 99 joueurs en ligne avec les bots). Au-delà de 16, douze
 * pions et une ligne « +N ».
 */
export function pawnGrid(count: number): { size: number; cols: number; visible: number } {
  if (count <= 1) return { size: 2.75, cols: 1, visible: count }
  if (count === 2) return { size: 2.1, cols: 2, visible: 2 }
  if (count <= 4) return { size: 1.95, cols: 2, visible: count }
  if (count <= 9) return { size: 1.4, cols: 3, visible: count }
  if (count <= 16) return { size: 1, cols: 4, visible: count }
  return { size: 1, cols: 4, visible: 12 }
}

/** Hauteur (rem) des pions d'une case : rangées de pions, plus la ligne « +N » s'il y en a une. */
export function pawnGridHeight(count: number): number {
  const { size, cols, visible } = pawnGrid(count)
  const rows = Math.ceil(visible / cols) + (visible < count ? 1 : 0)
  const heights = Array.from({ length: rows }, (_, i) => (visible < count && i === rows - 1 ? PAWN_OVERFLOW_REM : size))
  return heights.reduce((a, b) => a + b, 0) + (rows - 1) * PAWN_GAP_REM
}

/** Hauteur des lignes du classement : colonne de droite (37 rem), cadre et titre du panneau retirés. */
export const RANKING_LIST_REM = 32.5
const RANKING_ROW_MAX_REM = 5
/** En dessous, un nom ne se lit plus du canapé. */
const RANKING_ROW_MIN_REM = 2.1

/**
 * Lignes du classement : elles se partagent la hauteur de la colonne, hautes à
 * peu de joueurs, serrées à beaucoup ; ce qui ne tient pas (table nombreuse,
 * encadré des absents en tête de colonne) est résumé par une ligne « +N ».
 */
export function rankingRows(count: number, reservedRem = 0): { height: number; visible: number } {
  const avail = RANKING_LIST_REM - reservedRem
  const rows = Math.max(1, Math.min(count, Math.max(2, Math.floor(avail / RANKING_ROW_MIN_REM))))
  const height = Math.min(RANKING_ROW_MAX_REM, Math.floor((avail / rows) * 20) / 20)
  return { height, visible: rows < count ? rows - 1 : count }
}

/** Absents nommés dans l'encadré ; les autres résumés par « +N ». */
export const ABSENTS_VISIBLE = 2

/**
 * Hauteur (rem) de l'encadré « On attend X » en tête du classement, écart
 * compris : chaque absent sur deux lignes au plus.
 */
export function absentsBlockRem(count: number): number {
  if (count <= 0) return 0
  const named = Math.min(count, ABSENTS_VISIBLE)
  const line = 1.125 * 1.375
  let h = 1.125 + named * 2 * line + (named - 1) * 0.25
  if (count > named) h += 0.25 + line
  return h + 0.75
}

/** Hauteur de la liste des effets (à droite de la carte, cadre et titre du panneau retirés). */
export const EFFECTS_LIST_REM = 10.75
const EFFECT_ROW_TWO_REM = 3.5
const EFFECT_ROW_LINE_REM = 2.5
const EFFECT_GAP_REM = 0.25
/** Pastilles sur deux colonnes, quatre rangées. */
const EFFECT_CHIPS_MAX = 8

export type EffectRow = 'two' | 'line'

export type EffectsLayout = { mode: 'rows'; rows: EffectRow[] } | { mode: 'chips'; visible: number }

function effectRowsHeight(rows: EffectRow[]): number {
  return (
    rows.reduce((h, r) => h + (r === 'two' ? EFFECT_ROW_TWO_REM : EFFECT_ROW_LINE_REM), 0) +
    Math.max(0, rows.length - 1) * EFFECT_GAP_REM
  )
}

/**
 * Liste des effets en cours : jusqu'à 4, une ligne par effet avec le pion et
 * le nom de son porteur ; le partenaire d'une chaîne ou d'un miroir sur sa
 * propre ligne quand elle tient (sinon son pion seul), le titre de l'effet de
 * même. Au-delà, des pastilles sur deux colonnes où pions et icône
 * identifient joueurs et effet, puis « +N ».
 */
export function effectsLayout(effects: readonly Pick<TvPbEffect, 'partnerId'>[]): EffectsLayout {
  const n = effects.length
  if (n <= 4) {
    const rows: EffectRow[] = effects.map(() => 'line')
    effects.forEach((e, i) => {
      if (!e.partnerId) return
      rows[i] = 'two'
      if (effectRowsHeight(rows) > EFFECTS_LIST_REM) rows[i] = 'line'
    })
    // Titres des effets sans partenaire : tous ou aucun, pour des lignes régulières.
    const titled = rows.map((r, i) => (effects[i].partnerId ? r : 'two'))
    return { mode: 'rows', rows: effectRowsHeight(titled) <= EFFECTS_LIST_REM ? titled : rows }
  }
  return { mode: 'chips', visible: n <= EFFECT_CHIPS_MAX ? n : EFFECT_CHIPS_MAX - 1 }
}

/** Hauteur (rem) de la liste des effets telle que disposée. */
export function effectsLayoutHeight(layout: EffectsLayout, count: number): number {
  if (layout.mode === 'rows') return effectRowsHeight(layout.rows)
  const cells = layout.visible + (layout.visible < count ? 1 : 0)
  const rows = Math.ceil(cells / 2)
  return rows * EFFECT_ROW_LINE_REM + Math.max(0, rows - 1) * EFFECT_GAP_REM
}

/** Interligne des titres et lignes d'attente en lettre d'affiche. */
export const POSTER_LEADING = 0.95

export type TitleLayout = { sizeRem: number; lines: number; heightRem: number }

/** Nom de la case dans son bandeau : une ligne tant qu'il reste grand, deux pour une double case. */
export function titleLayout(title: string, widthRem: number): TitleLayout {
  const sizeRem = tvFitBox(title, widthRem, 4, 3, 1.5, POSTER_LEADING)
  const lines = Math.min(2, tvLines(title, widthRem, sizeRem))
  return { sizeRem, lines, heightRem: lines * sizeRem * POSTER_LEADING }
}

/** Jeton de la case en tête de carte. */
export const CARD_TOKEN_REM = 3

/** Hauteur (rem) du bandeau d'une carte : jeton et titre, marges et trait du bas compris. */
export function cardHeaderRem(title: TitleLayout): number {
  return Math.max(CARD_TOKEN_REM, title.heightRem) + 0.9375
}

/**
 * Hauteurs (rem) de la carte de case : la bande sous le plateau fait 14,4 rem,
 * dont 13 utiles une fois retirés le cadre et les marges du contenu. Sert à
 * choisir ce qui tient en entier plutôt que de laisser `overflow-hidden`
 * couper une ligne.
 */
const CARD = {
  budget: 13,
  gap: 0.5,
  textLine: 1.72,
  namedRow: 2.5,
  chipRow: 2.5,
  nothing: 2,
  width: 29.5,
  charWidth: 0.6,
}

/** Largeur du nom de la case : jeton retiré, et le numéro de case et le dé quand ils sont là. */
export const CARD_TITLE_REM = { alone: 25.5, withMeta: 17.5 }

/** Joueurs nommés un par ligne ; au-delà, des pastilles à pion seul. */
const NAMED_ROWS_MAX = 3

function chipWidth(change: TvPbChange): number {
  const digits = (n: number) => String(n).length
  let w = 1.25 + 1.4
  if (change.drinks > 0) w += 0.5 + CARD.charWidth * (1 + digits(change.drinks)) + 1.75
  if (change.to !== change.from) w += 0.5 + 1.75 + CARD.charWidth * digits(change.to + 1)
  return w
}

function packRows(widths: number[]): number {
  let rows = 0
  let used = Infinity
  for (const w of widths) {
    if (used + 0.5 + w > CARD.width) {
      rows += 1
      used = w
    } else used += 0.5 + w
  }
  return rows
}

/** Cible à montrer en tête des joueurs touchés : visée, mais absente des gorgées et déplacements. */
export function cardTargetId(card: Pick<TvPbCard, 'targetId' | 'changes'>): string | null {
  if (!card.targetId) return null
  return card.changes.some((c) => c.playerId === card.targetId) ? null : card.targetId
}

export type CardLayout = {
  /** Une ligne par joueur touché, avec son nom ; sinon des pastilles à pion seul. */
  named: boolean
  /** Joueurs touchés affichés ; le reste résumé par « +N ». */
  visibleChanges: number
  detailClamp: 0 | 1 | 2 | 3
  lineCount: number
  lineClamp: 1 | 2
  title: TitleLayout
}

/** Ce que la carte peut montrer EN ENTIER : le titre, les joueurs touchés, puis les notes, puis le texte du défi. */
export function cardLayout(
  card: Pick<TvPbCard, 'detail' | 'changes' | 'lines' | 'nothing' | 'targetId'> &
    Partial<Pick<TvPbCard, 'title' | 'caseNumber' | 'dice'>>
): CardLayout {
  const meta = card.caseNumber != null || card.dice != null
  const title = titleLayout(card.title ?? '', meta ? CARD_TITLE_REM.withMeta : CARD_TITLE_REM.alone)
  let avail = CARD.budget - cardHeaderRem(title) + CARD.gap
  const lineCost = (clamp: number) => CARD.gap + clamp * CARD.textLine
  if (card.nothing) avail -= CARD.gap + CARD.nothing

  const target = cardTargetId(card)
  const count = card.changes.length
  const namedRows = count + (target ? 1 : 0)
  // Les noms coûtent une ligne chacun : seulement si les notes et le défi gardent la leur.
  const named =
    namedRows <= NAMED_ROWS_MAX &&
    CARD.gap + namedRows * CARD.namedRow + card.lines.length * lineCost(1) + (card.detail ? lineCost(1) : 0) <= avail
  let visibleChanges = count
  if (namedRows > 0) {
    if (named) {
      avail -= CARD.gap + namedRows * CARD.namedRow
    } else {
      const maxRows = avail >= 2 * (CARD.chipRow + CARD.gap) + (card.lines.length > 0 || card.detail ? lineCost(1) : 0) ? 2 : 1
      const rowsFor = (shown: number) => {
        const widths = card.changes.slice(0, shown).map(chipWidth)
        if (target) widths.unshift(chipWidth({ playerId: target, drinks: 0, from: 0, to: 0 }))
        if (shown < count) widths.push(3)
        return packRows(widths)
      }
      while (rowsFor(visibleChanges) > maxRows && visibleChanges > 1) visibleChanges -= 1
      const rows = rowsFor(visibleChanges)
      avail -= CARD.gap + rows * CARD.chipRow + (rows - 1) * CARD.gap
    }
  }

  let lineCount = 0
  while (lineCount < card.lines.length && avail >= lineCost(1)) {
    avail -= lineCost(1)
    lineCount += 1
  }
  let detailClamp: 0 | 1 | 2 | 3 = 0
  if (card.detail && avail >= lineCost(1)) {
    detailClamp = avail >= lineCost(3) ? 3 : avail >= lineCost(2) ? 2 : 1
    avail -= lineCost(detailClamp)
  }
  const lineClamp: 1 | 2 = lineCount > 0 && avail >= lineCount * CARD.textLine ? 2 : 1
  return { named, visibleChanges, detailClamp, lineCount, lineClamp, title }
}

/** Dé posé à côté du résultat d'un tirage. */
export const PENDING_DIE_REM = 3.5
/** Rangée de la cible sous le bandeau. */
const PENDING_TARGET_REM = 2.5

export type PendingLayout = {
  title: TitleLayout
  detailClamp: 0 | 1 | 2 | 3
  /** Corps de la ligne d'attente ou de tirage, sur deux lignes au plus. */
  statusRem: number
  statusLines: number
}

/**
 * Ce que l'encadré « en attente » montre en entier dans la hauteur de la
 * carte : le nom de la case, la cible quand la ligne d'attente ne la nomme
 * pas, qui décide, puis le texte du défi dans ce qui reste.
 */
export function pendingLayout(p: {
  title: string
  detail: string | null
  targetRow: boolean
  /** Ligne d'attente ou de tirage, telle qu'affichée. */
  status: string
  die: boolean
}): PendingLayout {
  const title = titleLayout(p.title, CARD_TITLE_REM.alone)
  let avail = CARD.budget - cardHeaderRem(title) + CARD.gap
  if (p.targetRow) avail -= CARD.gap + PENDING_TARGET_REM
  const statusWidth = CARD.width - (p.die ? PENDING_DIE_REM + 1 : 0)
  const statusMax = Math.min(4.75, avail - CARD.gap - (p.detail ? CARD.gap + CARD.textLine : 0))
  const statusRem = tvFitBox(p.status, statusWidth, statusMax, 2.5, 1.5, POSTER_LEADING)
  const statusLines = Math.min(2, tvLines(p.status, statusWidth, statusRem))
  avail -= CARD.gap + Math.max(p.die ? PENDING_DIE_REM : 0, statusLines * statusRem * POSTER_LEADING)
  const detailLines = p.detail ? Math.floor((avail - CARD.gap) / CARD.textLine) : 0
  const detailClamp = Math.max(0, Math.min(3, detailLines)) as 0 | 1 | 2 | 3
  return { title, detailClamp, statusRem, statusLines }
}
