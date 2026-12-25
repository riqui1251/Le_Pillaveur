import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth-server'
import { buildRoomDto } from '@/lib/online-room'
import { publishRoomChanged } from '@/lib/online/room-bus'
import { parseBriefing, serializeBriefing } from '@/lib/online/briefing'
import { settleBriefing } from '@/lib/online/briefing-launch'
import { onlineErrorBody } from '@/lib/online-errors'

type Params = { params: Promise<{ roomId: string }> }

function readRoom(roomId: string) {
  return prisma.onlineRoom.findUnique({
    where: { id: roomId },
    select: { id: true, status: true, briefingJson: true, members: { select: { userId: true } } },
  })
}

type Room = NonNullable<Awaited<ReturnType<typeof readRoom>>>

const isMember = (room: Room, userId: string) => room.members.some((m) => m.userId === userId)

/**
 * Inscrit l'ack par compare-and-swap sur le JSON lu, comme markLeftInGame
 * (../route.ts) sur stateVersion : un update nu réécrivait la liste LUE et
 * effaçait les acks tombés entre-temps — 3 retenus sur 11 au même instant, et
 * la table attendait le timeout. Un tour perdu l'est toujours au profit d'un
 * AUTRE membre, qui n'ack qu'une fois : autant de tours que de membres suffisent.
 * Rien à inscrire si la partie a été lancée entre-temps, ou si le joueur est parti.
 */
async function recordAck(initial: Room, userId: string): Promise<void> {
  let room = initial
  for (let attempt = 1; ; attempt += 1) {
    const briefing = parseBriefing(room.briefingJson) ?? { startedAt: Date.now(), acks: [] }
    if (briefing.acks.includes(userId)) return
    const { count } = await prisma.onlineRoom.updateMany({
      where: { id: room.id, status: 'briefing', briefingJson: room.briefingJson },
      data: { briefingJson: serializeBriefing({ ...briefing, acks: [...briefing.acks, userId] }) },
    })
    if (count > 0) {
      publishRoomChanged(room.id, { type: 'changed' })
      return
    }
    if (attempt >= initial.members.length) return
    const fresh = await readRoom(room.id)
    if (fresh?.status !== 'briefing' || !isMember(fresh, userId)) return
    room = fresh
  }
}

/**
 * « J'ai fini de lire le tuto » : enregistre l'ack du joueur, et démarre la
 * partie quand TOUS les membres actuels ont ack — ou au timeout (filet
 * anti-AFK, `{ timeout: true }` envoyé par tous les clients à l'échéance et
 * vérifié côté serveur). Idempotent : les ticks retardataires reçoivent le
 * salon tel quel une fois la partie lancée.
 */
export async function POST(request: Request, { params }: Params) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json(onlineErrorBody('auth_required'), { status: 401 })

  const { roomId } = await params
  const found = await readRoom(roomId)
  if (!found) return NextResponse.json(onlineErrorBody('room_not_found'), { status: 404 })
  if (!isMember(found, user.id)) {
    return NextResponse.json(onlineErrorBody('forbidden'), { status: 403 })
  }
  // Partie déjà lancée (dernier ack ou timeout concurrent) : no-op tranquille.
  if (found.status !== 'briefing') {
    const dto = await buildRoomDto(roomId, user.id)
    return NextResponse.json({ room: dto })
  }

  const payload = await request.json().catch(() => ({}))
  const timeoutTick = payload?.timeout === true
  if (!timeoutTick) await recordAck(found, user.id)
  await settleBriefing(roomId, { timeoutTick })

  const dto = await buildRoomDto(roomId, user.id)
  return NextResponse.json({ room: dto })
}
