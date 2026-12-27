"use client"

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type MutableRefObject } from 'react'
import { useTranslations } from 'next-intl'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { PawnFigure, TableScene, type TablePawn } from '@/components/table-scene/TableScene'
import { usePawnJumps } from '@/components/table-scene/usePawnJumps'
import { useAuth } from '@/hooks/useAuth'
import { useBrowserOnline } from '@/hooks/useBrowserOnline'
import type { HubGame } from '@/hooks/useHubGames'
import { useLocalTable } from '@/hooks/useLocalTable'
import { useRouter } from '@/i18n/navigation'
import { letteringWidth } from '@/lib/moods/lettering'
import { enterLocalPlay } from '@/lib/local-play-client'
import { seatsFor } from '@/lib/moods/ways'
import { PLAYER_NAME_MAX_LENGTH } from '@/lib/players'
import { Hero } from './Hero'
import { PencilIcon, PlusIcon } from './icons'
import type { Box } from './origin'
import { useDevice } from './useDevice'

/**
 * « Qui joue ? » : l'appareil est posé au milieu, avec exactement les places
 * que le jeu demande. On touche ceux que l'appareil connaît, ils sautent
 * dessus ; on ajoute les autres par leur prénom.
 */
export function WhoPlays({
  game,
  seen,
  refusal,
  onGo,
}: {
  game: HubGame
  seen: MutableRefObject<Box | null>
  refusal: string | null
  onGo: (seated: TablePawn[]) => void
}) {
  const t = useTranslations('hub.table')
  const device = useDevice()
  const router = useRouter()
  const { user } = useAuth()
  const browserOnline = useBrowserOnline()
  const table = useLocalTable()
  const { seated, bench, loading } = table
  const scene = useRef<HTMLDivElement>(null)
  const go = useRef<HTMLButtonElement>(null)
  const jumpFrom = usePawnJumps(scene)
  // null : personne n'a encore choisi, le champ s'ouvre seul quand il manque du monde et que le rang est vide.
  const [adding, setAdding] = useState<boolean | null>(null)

  const { min } = seatsFor(game, 'ici')
  const missing = Math.max(0, min - seated.length)
  const naming = adding ?? (!loading && missing > 0 && bench.length === 0)

  // La page du jeu se prépare pendant qu'on s'installe : le départ est immédiat.
  useEffect(() => router.prefetch(game.path), [router, game.path])

  // Icônes, pions et victoires de chacun. La page est protégée : un visiteur reçoit d'abord son accès « sur cet appareil ».
  const editPlayers = async () => {
    if (!user) await enterLocalPlay().catch(() => undefined)
    router.push(`/joueurs?next=${encodeURIComponent(game.path)}`)
  }

  const title = seated.length === 0 ? t('who.title') : seated.length === 1 ? t('who.titleOne') : t('who.titleMany', { count: seated.length })

  return (
    <div className="mood-who">
      <Hero id={game.id} seen={seen} className="mood-who-hero" />
      <header className="mood-who-head">
        <DialogPrimitive.Title className="mood-who-title" style={{ '--title-em': letteringWidth(title, -0.02).toFixed(3) } as CSSProperties}>
          {title}
        </DialogPrimitive.Title>
        <DialogPrimitive.Description className="mood-who-text">
          {t('who.hint', { game: game.title, min, one: t(`one.${device}`) })}
        </DialogPrimitive.Description>
      </header>

      <div ref={scene} data-tour="who-table" className="mood-who-scene">
        <TableScene
          way="ici"
          pawns={seated}
          missing={missing}
          renderSeat={(pawn, figure) => (
            <button type="button" data-pawn={pawn.id} aria-pressed onClick={() => table.stand(pawn)}>
              {figure}
            </button>
          )}
          renderEmpty={(figure) => (
            <button type="button" aria-label={t('who.addLong')} onClick={() => setAdding(true)}>
              {figure}
            </button>
          )}
        />
      </div>

      {refusal ? (
        <p role="alert" className="mood-refusal">
          {refusal}
        </p>
      ) : (
        !naming && (
          <p className="mood-who-help">{seated.length === 0 ? (bench.length > 0 && t(`who.touchFirst.${device}`)) : t('who.touch')}</p>
        )
      )}
      {naming ? (
        <NameForm
          // Ouvert d'un toucher, le clavier suit ; ouvert tout seul, il cacherait la table avant qu'on l'ait vue.
          autoFocus={adding === true || device === 'screen'}
          onAdd={(name) => {
            const refusal = table.addByName(name)
            if (!refusal) setAdding(true)
            return refusal
          }}
          onDone={
            seated.length + bench.length > 0
              ? () => {
                  setAdding(false)
                  go.current?.focus()
                }
              : null
          }
        />
      ) : (
        <>
          <button type="button" data-tour="who-add" className="mood-who-add" onClick={() => setAdding(true)}>
            <span className="mood-who-plus">
              <PlusIcon />
            </span>
            {t(device === 'screen' ? 'who.addLong' : 'who.add')}
          </button>
          <ul data-tour={bench.length > 0 ? 'who-bench' : undefined} className="mood-bench">
            {bench.map((pawn) => (
              <li key={pawn.id}>
                <button
                  type="button"
                  aria-pressed={false}
                  onClick={(event) => {
                    jumpFrom(pawn.id, event.currentTarget)
                    table.sit(pawn)
                  }}
                >
                  <PawnFigure look={pawn.look} />
                  <span className="table-name">{pawn.name}</span>
                </button>
              </li>
            ))}
            {browserOnline && seated.length + bench.length > 0 && (
              <li className="mood-bench-edit">
                <button type="button" aria-label={t('who.editLong')} onClick={() => void editPlayers()}>
                  <span>
                    <PencilIcon />
                  </span>
                  {t('who.edit')}
                </button>
              </li>
            )}
          </ul>
        </>
      )}

      <button
        ref={go}
        type="button"
        data-tour="who-go"
        aria-disabled={missing > 0 || undefined}
        className="mood-play"
        data-short={missing > 0 || undefined}
        onClick={() => (missing > 0 ? setAdding(true) : onGo(seated))}
      >
        {seated.length === 0 ? t('who.need', { min }) : missing > 0 ? t('who.more', { count: missing }) : t('who.go', { count: seated.length })}
      </button>
      <p className="sr-only" aria-live="polite">
        {table.said}
      </p>
    </div>
  )
}

/** Un prénom, et le pion tombe à sa place. Le champ garde la main : on enchaîne toute la table. */
function NameForm({
  autoFocus,
  onAdd,
  onDone,
}: {
  autoFocus: boolean
  onAdd: (name: string) => string | null
  onDone: (() => void) | null
}) {
  const t = useTranslations('hub.table')
  const field = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState('')
  const [refusal, setRefusal] = useState<string | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    field.current?.focus()
    if (!draft.trim()) return
    const refused = onAdd(draft)
    setRefusal(refused)
    if (!refused) setDraft('')
  }

  return (
    <form data-tour="who-name" className="mood-name-form" onSubmit={submit}>
      <div className="mood-field-row">
        <input
          ref={field}
          autoFocus={autoFocus}
          value={draft}
          onChange={(event) => {
            setRefusal(null)
            setDraft(event.target.value)
          }}
          placeholder={t('who.name')}
          aria-label={t('who.name')}
          aria-invalid={refusal !== null || undefined}
          maxLength={PLAYER_NAME_MAX_LENGTH}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="next"
          className="mood-field"
        />
        <button type="submit" aria-label={t('who.add')} className="mood-field-add">
          <PlusIcon />
        </button>
      </div>
      {refusal && (
        <p role="alert" className="mood-refusal">
          {refusal}
        </p>
      )}
      {onDone && (
        <button type="button" className="mood-link" onClick={onDone}>
          {t('who.done')}
        </button>
      )}
    </form>
  )
}
