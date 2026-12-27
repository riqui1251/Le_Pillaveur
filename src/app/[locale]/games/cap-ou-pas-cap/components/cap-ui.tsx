"use client"

import { Fragment, useRef } from 'react'
import { useTranslations } from 'next-intl'
import type { Player } from '@/lib/players'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { PlayingCard, PlayingCardBack } from '@/components/ui/PlayingCard'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { PlayerName } from '@/components/ui/PlayerName'
import { cn } from '@/lib/utils'
import { CAP_PRICE_MAX, splitPlayerToken, type CapCard, type CapKind } from '@/lib/cap-ou-pas-cap/engine'

/** Prix de la carte en pastilles rouge carreau, sur 5 : le piquant se lit avant le texte. */
function CapPricePips({ price }: { price: number }) {
  return (
    <span aria-hidden className="flex items-center gap-1">
      {Array.from({ length: CAP_PRICE_MAX }, (_, i) => (
        <span
          key={i}
          className={cn('h-4 w-4 rounded-full border-2 border-coal', i < price && 'bg-suit-red')}
        />
      ))}
    </span>
  )
}

/** Le texte de la carte, `{player}` remplacé par le nom (encre pure : pas de cosmétique sur la crème). */
function CapCardText({ text, targetName }: { text: string; targetName: string | null }) {
  return (
    <>
      {splitPlayerToken(text).map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <strong className="font-normal text-suit-red">{targetName ?? ''}</strong>}
          {part}
        </Fragment>
      ))}
    </>
  )
}

/** Face de la carte tirée : type (rouge carreau), thème, texte en lettres d'affiche, prix. */
export function CapCardFace({
  card,
  targetName,
  stake,
  doubled,
  soft,
  className,
}: {
  card: CapCard
  targetName: string | null
  /** Ce que coûte la carte en jeu : son prix, doublé après un renvoi. */
  stake: number
  doubled: boolean
  soft: boolean
  className?: string
}) {
  const t = useTranslations('games.cap-ou-pas-cap')
  return (
    <PlayingCard className={cn('flex flex-col items-center gap-3 rounded-[22px] border-[3px] px-4 py-4 text-center', className)}>
      <div className="flex flex-col items-center">
        <p className="font-poster text-[34px] leading-none text-suit-red">{t(`kinds.${card.kind}`)}</p>
        <p className="text-[15px] font-bold">{t(`themes.${card.theme}`)}</p>
      </div>
      {/* Les questions longues (et leurs traductions) passent un cran plus petit pour tenir sur la carte. */}
      <p
        className={cn(
          'flex flex-1 items-center text-balance break-words font-poster',
          card.text.length > 110 ? 'text-[length:min(1.8125rem,3.8dvh)] leading-[1.08]' : 'text-[length:min(2.25rem,4.5dvh)] leading-[1.05]'
        )}
      >
        <span>
          <CapCardText text={card.text} targetName={targetName} />
        </span>
      </p>
      <div className="flex flex-col items-center gap-1.5 self-stretch border-t-2 border-dashed border-coal/40 pt-2.5">
        <CapPricePips price={card.price} />
        <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 font-poster text-[34px] leading-none">
          {t(soft ? 'soft.game.price' : 'game.price', { count: stake })}
          {doubled && (
            <span className="rounded-full border-2 border-coal bg-suit-red px-2.5 py-0.5 text-[20px] text-cream">
              {t('game.doubled')}
            </span>
          )}
        </p>
      </div>
    </PlayingCard>
  )
}

/** Dos de carte Vérité / Action : un toucher tire la carte et la retourne. */
export function CapChoiceBack({
  kind,
  disabled,
  onPick,
}: {
  kind: CapKind
  disabled: boolean
  onPick: () => void
}) {
  const t = useTranslations('games.cap-ou-pas-cap')
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      className="group flex min-w-0 flex-col items-center rounded-2xl p-1 transition-transform active:scale-[0.98] disabled:opacity-40"
    >
      <PlayingCardBack className="aspect-[5/7] w-full max-w-[min(12rem,23dvh)] transition-transform duration-200 motion-safe:group-hover:-translate-y-1" />
      <span className="mt-2 font-poster text-[36px] leading-none">{t(`kinds.${kind}`)}</span>
      <span className="text-base font-semibold">{t(`game.hints.${kind}`)}</span>
    </button>
  )
}

/** Joker « Retour à l'envoyeur » : le joueur au tour choisit qui reçoit la carte, au double du prix. */
export function CapJokerDialog({
  open,
  players,
  price,
  soft,
  onPick,
  onClose,
  fallbackFocus,
}: {
  open: boolean
  /** Les destinataires possibles : toute la table sauf le lanceur. */
  players: Player[]
  /** Prix inscrit sur la carte, pas le prix en jeu : celui-ci est déjà doublé pendant l'animation de sortie d'un renvoi. */
  price: number
  soft: boolean
  onPick: (playerId: string) => void
  onClose: () => void
  /** Reçoit le focus à la fermeture quand le bouton qui a ouvert la fenêtre a disparu (carte renvoyée). */
  fallbackFocus: () => HTMLElement | null
}) {
  const t = useTranslations('games.cap-ou-pas-cap')
  // Ouverte sans Trigger, Radix rend le focus au Trigger absent : il tombait sur <body> et le
  // clavier repartait du haut de la page. Le focus n'a pas encore bougé à onOpenAutoFocus.
  const openerRef = useRef<HTMLElement | null>(null)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={undefined}
        onOpenAutoFocus={() => {
          const active = document.activeElement
          openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const opener = openerRef.current
          openerRef.current = null
          const target = opener?.isConnected ? opener : fallbackFocus()
          target?.focus({ preventScroll: true })
        }}
        className="max-h-[92dvh] max-w-sm gap-0 overflow-y-auto border-[3px] p-5"
      >
        <DialogTitle>{t('joker.title')}</DialogTitle>
        <DialogDescription className="mt-2">
          {t(soft ? 'soft.joker.body' : 'joker.body', { count: price * 2 })}
        </DialogDescription>
        <ul className="mt-4 space-y-2">
          {players.map((player) => (
            <li key={player.id}>
              <button
                type="button"
                onClick={() => onPick(player.id)}
                className="flex min-h-[3.5rem] w-full items-center gap-3 rounded-xl border-2 border-line bg-sheet px-3 py-2 text-left transition-colors hover:bg-gold/40"
              >
                <PlayerCoaster player={player} className="h-10 w-10 text-xl" />
                <span className="min-w-0 truncate font-poster text-[28px] leading-[1.15]">
                  <PlayerName player={player} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <Button variant="quiet" size="game" className="mt-4 w-full" onClick={onClose}>
          {t('joker.cancel')}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
