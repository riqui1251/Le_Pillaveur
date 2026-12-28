"use client"

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Plus, X } from 'lucide-react'
import { PawnCoaster } from '@/components/pawns/PawnCoaster'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { usePlayers } from '@/hooks/usePlayers'
import { useLocalTablePawns } from '@/hooks/useTablePawns'
import { defaultPawnLook, lineupPawns } from '@/lib/pawns/look'
import { getColorFromClass } from '@/lib/playerUtils'
import { getSelectedPlayerIds } from '@/lib/selectedPlayers'
import { validateLocalPlayerName } from '@/lib/name-moderation'
import { PLAYER_NAME_MAX_LENGTH } from '@/lib/players'
import { readBandes, type SoireeBande } from '@/lib/soiree/storage'
import { SoireeCta, StepHeader } from './soiree-ui'

const MIN_PLAYERS = 2
const MAX_PLAYERS = 12

/** Un pion devant chaque case de prénom, avant que le joueur existe. */
const LINEUP = lineupPawns(MAX_PLAYERS)

type Row = { key: string; name: string }

let rowSeq = 0
const newRow = (): Row => ({ key: `r${++rowSeq}`, name: '' })

export type BandeChoice = { players: { id: string; name: string }[]; bande: SoireeBande | null }

/**
 * Qui joue : on TOUCHE les joueurs locaux déjà enregistrés sur le téléphone
 * (src/lib/players.ts, ceux de la page Joueurs), posés chacun sur son
 * sous-verre — on ne retape pas leurs prénoms. Un nouveau prénom crée le
 * joueur tout de suite, avec le même filtre que la page Joueurs. Sans aucun
 * joueur enregistré, des cases de prénoms (autant que demandé à l'accueil)
 * servent à créer la bande.
 */
export function BandeStep({ initialCount, initialBandeId, previous, onDone }: { initialCount: number; initialBandeId: string | null; previous: BandeChoice | null; onDone: (choice: BandeChoice) => void }) {
  const t = useTranslations('soiree.bande')
  const { players, loading, addPlayers } = usePlayers()
  const { looks } = useLocalTablePawns(players)
  const [selected, setSelected] = useState<string[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [draft, setDraft] = useState('')
  const [bandes, setBandes] = useState<SoireeBande[]>([])
  const [bandeId, setBandeId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const prefilled = useRef(false)

  // Une fois les joueurs lus : la bande déjà choisie (retour depuis l'ambiance), celle demandée, sinon la dernière sélection de l'appareil.
  useEffect(() => {
    if (loading || prefilled.current) return
    prefilled.current = true
    const known = readBandes()
    setBandes(known)
    const existing = new Set(players.map((p) => p.id))
    const bande = previous ? previous.bande : known.find((b) => b.id === initialBandeId)
    const ids = (previous ? previous.players.map((p) => p.id) : bande ? bande.playerIds : getSelectedPlayerIds()).filter((id) => existing.has(id)).slice(0, MAX_PLAYERS)
    setSelected(ids)
    if (bande && ids.length > 0) setBandeId(bande.id)
    if (players.length === 0) setRows(Array.from({ length: initialCount }, newRow))
  }, [loading, players, initialBandeId, initialCount, previous])

  // La synchro du compte peut changer la liste sous nos yeux : un joueur
  // supprimé se décoche, un joueur qui a pris l'id du nuage reste coché.
  const before = useRef(players)
  useEffect(() => {
    const old = before.current
    before.current = players
    if (!prefilled.current || old === players) return
    setSelected((all) => {
      const next = all.flatMap((id) => {
        if (players.some((p) => p.id === id)) return [id]
        const name = old.find((p) => p.id === id)?.name.toLocaleLowerCase()
        const same = players.find((p) => p.name.toLocaleLowerCase() === name)
        return same ? [same.id] : []
      })
      return next.length === all.length && next.every((id, i) => id === all[i]) ? all : Array.from(new Set(next))
    })
    // Joueurs arrivés du compte après les cases vides : on les touche au lieu de les retaper.
    if (old.length === 0 && players.length > 0) setRows((all) => all.filter((r) => r.name.trim()))
  }, [players])

  const fail = (message: string) => setError(message)
  const nameTaken = (name: string) => players.find((p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase())

  const toggle = (id: string) => {
    setError(null)
    setBandeId(null)
    setSelected((all) => (all.includes(id) ? all.filter((x) => x !== id) : all.length >= MAX_PLAYERS ? all : [...all, id]))
  }

  const loadBande = (bande: SoireeBande) => {
    const existing = new Set(players.map((p) => p.id))
    const ids = bande.playerIds.filter((id) => existing.has(id)).slice(0, MAX_PLAYERS)
    if (ids.length === 0) return
    setSelected(ids)
    setBandeId(bande.id)
    setError(null)
  }

  /** Crée le joueur tapé (ou coche celui qui porte déjà ce prénom). */
  const addDraft = () => {
    const name = draft.trim()
    if (!name) return
    setError(null)
    const known = nameTaken(name)
    if (known) {
      if (!selected.includes(known.id)) toggle(known.id)
      setDraft('')
      return
    }
    if (!validateLocalPlayerName(name, PLAYER_NAME_MAX_LENGTH).ok) return fail(t('errors.refused', { name }))
    if (selected.length >= MAX_PLAYERS) return
    const { created } = addPlayers([name])
    if (!created[0]) return fail(t('errors.refused', { name }))
    setSelected((all) => [...all, created[0].id])
    setBandeId(null)
    setDraft('')
  }

  const submit = () => {
    // Cases de prénoms (aucun joueur enregistré) : on crée ceux qui sont remplis.
    const typed = rows.map((r) => r.name.trim()).filter(Boolean)
    const seen = new Set<string>()
    for (const name of typed) {
      const key = name.toLocaleLowerCase()
      if (seen.has(key)) return fail(t('errors.duplicate', { name }))
      seen.add(key)
    }
    const toCreate = typed.filter((name) => !nameTaken(name))
    const refused = toCreate.find((name) => !validateLocalPlayerName(name, PLAYER_NAME_MAX_LENGTH).ok)
    if (refused) return fail(t('errors.refused', { name: refused }))
    const { created } = toCreate.length ? addPlayers(toCreate) : { created: [] }
    const typedIds = typed.map((name) => (nameTaken(name) ?? created.find((p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase()))?.id)
    if (typedIds.some((id) => !id)) return fail(t('errors.refused', { name: toCreate[0] ?? '' }))
    const ids = Array.from(new Set([...selected, ...(typedIds as string[])])).slice(0, MAX_PLAYERS)
    if (ids.length < MIN_PLAYERS) return fail(t('errors.tooFew', { min: MIN_PLAYERS }))
    const all = [...players, ...created]
    onDone({
      players: ids.map((id) => ({ id, name: all.find((p) => p.id === id)?.name ?? '?' })),
      bande: bandeId ? bandes.find((b) => b.id === bandeId) ?? null : null,
    })
  }

  const count = selected.length + rows.filter((r) => r.name.trim()).length

  return (
    <>
      <StepHeader eyebrow={t('eyebrow')} title={t('title')} lead={players.length > 0 ? t('leadKnown') : t('lead')} />

      {bandes.length > 0 && (
        <div className="space-y-2">
          <p className="text-[15px] font-bold">{t('bandes')}</p>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
            {bandes.map((b) => (
              <button key={b.id} type="button" onClick={() => loadBande(b)} aria-pressed={bandeId === b.id} className={chipClass(bandeId === b.id)}>
                {b.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {players.length > 0 && (
        <div className="-mx-1.5 grid grid-cols-3 gap-x-2.5 gap-y-2 sm:grid-cols-4" role="group" aria-label={t('known')}>
          {players.map((p) => {
            const on = selected.includes(p.id)
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(p.id)}
                className="min-w-0 rounded-3xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
              >
                <PawnCoaster look={looks.get(p.id) ?? defaultPawnLook(p.id)} name={p.name} color={getColorFromClass(p.preferences.color)} on={on} />
              </button>
            )
          })}
        </div>
      )}

      {rows.length > 0 && (
        <ol className="space-y-2.5" aria-label={t('listLabel')}>
          {rows.map((row, i) => (
            <li key={row.key} className="flex h-16 items-center gap-2 rounded-2xl border-[2.5px] border-line bg-sheet pl-3 pr-1.5 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-focus">
              <PlayerPawn look={LINEUP[i % LINEUP.length]} height={50} />
              <label className="sr-only" htmlFor={`soiree-player-${row.key}`}>
                {t('nameLabel', { number: i + 1 })}
              </label>
              <input
                id={`soiree-player-${row.key}`}
                value={row.name}
                onChange={(e) => {
                  setError(null)
                  const name = e.target.value
                  setRows((all) => all.map((r) => (r.key === row.key ? { ...r, name } : r)))
                }}
                placeholder={t('placeholder', { number: i + 1 })}
                maxLength={PLAYER_NAME_MAX_LENGTH}
                autoComplete="off"
                autoCapitalize="words"
                enterKeyHint="next"
                className="h-full min-w-0 flex-1 bg-transparent text-lg font-semibold text-ink placeholder:text-ink/70 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setRows((all) => (all.length > 1 ? all.filter((r) => r.key !== row.key) : all))}
                aria-label={t('remove', { number: i + 1 })}
                className="grid h-11 w-11 place-items-center rounded-xl transition-colors hover:bg-ink/10 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
              >
                <X aria-hidden className="h-5 w-5" strokeWidth={3} />
              </button>
            </li>
          ))}
        </ol>
      )}

      {players.length > 0 && (
        <form
          className="flex items-center gap-2.5"
          onSubmit={(e) => {
            e.preventDefault()
            addDraft()
          }}
        >
          <label className="sr-only" htmlFor="soiree-new-player">{t('newLabel')}</label>
          <input
            id="soiree-new-player"
            value={draft}
            onChange={(e) => {
              setError(null)
              setDraft(e.target.value)
            }}
            placeholder={t('newPlaceholder')}
            maxLength={PLAYER_NAME_MAX_LENGTH}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
            className="h-[58px] min-w-0 flex-1 rounded-2xl border-[2.5px] border-line bg-sheet px-4 text-lg font-semibold text-ink placeholder:text-ink/70 focus:outline focus:outline-[3px] focus:outline-offset-2 focus:outline-focus"
          />
          <Button
            type="submit"
            variant="quiet"
            aria-label={t('add')}
            className="h-[58px] w-[58px] shrink-0 rounded-2xl border-[2.5px] p-0"
            disabled={selected.length >= MAX_PLAYERS}
          >
            <Plus aria-hidden className="h-7 w-7" strokeWidth={3} />
          </Button>
        </form>
      )}

      {rows.length > 0 && rows.length < MAX_PLAYERS && (
        <Button variant="quiet" size="game" className="self-start" onClick={() => setRows((all) => [...all, newRow()])}>
          <Plus aria-hidden className="mr-1.5 h-5 w-5" strokeWidth={3} />
          {t('add')}
        </Button>
      )}

      {error && (
        <p role="alert" className="rounded-2xl border-2 border-line bg-gold px-3.5 py-2.5 text-[15px] font-bold text-coal">
          {error}
        </p>
      )}

      <SoireeCta>
        <Button variant="primary" size="page" className="w-full" onClick={submit} disabled={loading || count < MIN_PLAYERS}>
          {count < MIN_PLAYERS ? t('pickMore', { min: MIN_PLAYERS }) : t('continue', { count })}
        </Button>
      </SoireeCta>
    </>
  )
}
