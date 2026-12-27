"use client"

import { useCallback, useState, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { TableScene } from '@/components/table-scene/TableScene'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineEntry } from '@/hooks/useOnlineEntry'
import { useTableByCode } from '@/hooks/useTableByCode'
import { useOnlineTablePawns } from '@/hooks/useTablePawns'
import { useRouter } from '@/i18n/navigation'
import { getGameById } from '@/lib/games'
import { letteringWidth } from '@/lib/moods/lettering'
import { defaultPawnLook } from '@/lib/pawns/look'
import { ROOM_CODE_LENGTH, clearPendingJoin, typedRoomCode } from '@/lib/pending-join'
import { tablePawnOf } from '@/lib/table-pawns'
import { FirstName } from './FirstName'
import { BackIcon } from './icons'
import { useHubDialog } from './useHubDialog'
import '@/styles/moods.css'

/**
 * « J'ai un code » : six cases, la table apparaît avec ceux qui y sont, un
 * prénom et on est assis. Le même écran accueille un lien ou un QR de table :
 * le code y est déjà.
 */
export function JoinByCode({
  open,
  code = null,
  refusal = null,
  onClose,
}: {
  open: boolean
  /** Code apporté par un lien : rien à taper. */
  code?: string | null
  /** Pourquoi ce code n'a pas marché, s'il a déjà été essayé. */
  refusal?: string | null
  onClose: () => void
}) {
  const tCommon = useTranslations('common')
  const { modal, contentProps } = useHubDialog(open)
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()} modal={modal}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="mood-veil" onClick={onClose} />
        <DialogPrimitive.Content className="mood-scope mood-code" aria-describedby={undefined} {...contentProps}>
          <CodeScreen key={code ?? ''} brought={code} refused={refusal} />
          <DialogPrimitive.Close className="mood-round mood-round-left" aria-label={tCommon('back')}>
            <BackIcon />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function CodeScreen({ brought, refused }: { brought: string | null; refused: string | null }) {
  const t = useTranslations('hub.table.code')
  const tGate = useTranslations('joinGate')
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const [code, setCode] = useState(brought ?? '')
  const [name, setName] = useState('')
  const table = useTableByCode(code)
  // À la place de cet écran : revenir en arrière depuis la table mène aux jeux, pas au code.
  const online = useOnlineEntry(useCallback((gameId: string) => router.replace(getGameById(gameId)?.path ?? '/jeux'), [router]))

  const room = table?.state === 'found' ? table.room : null
  const members = room?.members ?? []
  const players = members.map((member) => ({ id: member.userId, name: member.displayName }))
  const pawns = useOnlineTablePawns(players, members)
  const me = user ? '' : name.trim()
  const host = members.find((member) => member.isHost) ?? members[0]

  const sit = () => {
    clearPendingJoin()
    online.ask({ kind: 'join', room: { code } })
  }
  const title = t('title')
  const refusal =
    online.refusal ??
    (table?.state === 'unknown' ? t('unknown') : table?.state === 'unreachable' ? tGate('error') : code === brought && !online.busy ? refused : null)

  return (
    <>
      <DialogPrimitive.Title className="mood-code-title" style={{ '--title-em': letteringWidth(title, -0.02).toFixed(3) } as CSSProperties}>
        {title}
      </DialogPrimitive.Title>
      <div className="mood-cells">
        <div aria-hidden>
          {Array.from({ length: ROOM_CODE_LENGTH }, (_, index) => (
            <span key={index} data-next={index === code.length || undefined}>
              {code[index]}
            </span>
          ))}
        </div>
        <input
          value={code}
          onChange={(event) => setCode(typedRoomCode(event.target.value))}
          aria-label={t('field')}
          aria-invalid={table?.state === 'unknown' || undefined}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="next"
          // Le code est venu avec le lien : ouvrir le clavier cacherait la table.
          autoFocus={brought === null}
        />
      </div>

      {refusal ? (
        <p role="alert" className="mood-refusal">
          {refusal}
        </p>
      ) : (
        <>
          {code.length < ROOM_CODE_LENGTH && <p className="mood-code-text">{t('hint')}</p>}
          {table?.state === 'searching' && (
            <p role="status" className="mood-code-text mood-code-searching">
              {t('searching')}
            </p>
          )}
        </>
      )}

      {room && host && !authLoading && (
        <div className="mood-code-table">
          <TableScene
            way="chacun"
            pawns={[
              ...players.map((player) => ({ ...player, look: tablePawnOf(pawns, player.id, player.name).look })),
              ...(me ? [{ id: 'moi', name: me, look: defaultPawnLook(me) }] : []),
            ]}
            missing={me ? 0 : 1}
          />
          <p className="mood-code-text">
            {t('host', { host: host.displayName })}
            {!user && ` ${t('free')}`}
          </p>
          {user ? (
            <button type="button" autoFocus aria-disabled={online.busy || undefined} className="mood-play" onClick={() => !online.busy && sit()}>
              {online.busy ? t('sitting') : t('sit')}
            </button>
          ) : (
            <FirstName
              name={name}
              onName={setName}
              submitLabel={t('sit')}
              accountHref={`/jeux?join=${code}`}
              onNamed={sit}
              autoFocus={brought === null}
            />
          )}
        </div>
      )}
    </>
  )
}
