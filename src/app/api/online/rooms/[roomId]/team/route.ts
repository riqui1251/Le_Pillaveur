import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth-server'
import { buildRoomDto } from '@/lib/online-room'
import { parseRoomSettings, type RoomSettings } from '@/lib/online-game-state'
import { TC_MODES } from '@/lib/toucher-coule/engine'
import { TABOU_MAX_PLAYERS } from '@/lib/tabou/engine'
import { MC_MAX_PLAYERS } from '@/lib/mots-codes/engine'
import { publishRoomChanged } from '@/lib/online/room-bus'
import { onlineErrorBody } from '@/lib/online-errors'

type Params = { params: Promise<{ roomId: string }> }

const TABOU_MAX_PER_TEAM = TABOU_MAX_PLAYERS / 2

/**
 * Un essai perdu l'est toujours au profit d'une autre écriture des réglages :
 * un choix par joueur de la plus grande table, et autant pour ceux qui changent
 * d'avis et l'hôte qui règle.
 */
const WRITE_ATTEMPTS = 2 * TABOU_MAX_PLAYERS

/**
 * Choix d'équipe (Toucher-Coulé, Tabou Vocal, Mots Codés) : chaque membre
 * choisit SA propre équipe pendant le lobby — contrairement aux settings qui
 * sont réservés à l'hôte.
 *
 * Écrit par compare-and-swap sur les réglages lus, comme l'ack du tuto
 * (briefing-ack) : un update nu réécrivait le JSON LU et effaçait les choix
 * tombés entre-temps — 3 retenus sur 11 au même instant. À chaque essai, la
 * table est relue et TOUT est revérifié : l'équipe a pu se remplir, la partie
 * se lancer, l'hôte changer de jeu.
 */
export async function PUT(request: Request, { params }: Params) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json(onlineErrorBody('auth_required'), { status: 401 })
  }

  const { roomId } = await params
  const body = await request.json().catch(() => ({}))
  const team = body.team === 'A' || body.team === 'B' ? body.team : null

  for (let attempt = 1; ; attempt += 1) {
    const room = await prisma.onlineRoom.findUnique({
      where: { id: roomId },
      include: { members: { select: { userId: true } } },
    })
    if (!room) {
      return NextResponse.json(onlineErrorBody('room_not_found'), { status: 404 })
    }
    if (room.status !== 'waiting') {
      return NextResponse.json(onlineErrorBody('game_already_started'), { status: 409 })
    }
    if (room.gameId !== 'toucher-coule' && room.gameId !== 'tabou' && room.gameId !== 'mots-codes') {
      return NextResponse.json(onlineErrorBody('teams_not_supported'), { status: 400 })
    }
    if (!room.members.some((m) => m.userId === user.id)) {
      return NextResponse.json(onlineErrorBody('forbidden'), { status: 403 })
    }
    if (!team) {
      return NextResponse.json(onlineErrorBody('invalid_team'), { status: 400 })
    }

    const settings = parseRoomSettings(room.settingsJson)
    const isTabou = room.gameId === 'tabou'
    const isMotsCodes = room.gameId === 'mots-codes'
    const teamsKey = isTabou ? 'tabouTeams' : isMotsCodes ? 'mcTeams' : 'tcTeams'
    const teams = { ...(settings[teamsKey] ?? {}) }
    const perTeam = isTabou
      ? TABOU_MAX_PER_TEAM
      : isMotsCodes
        ? MC_MAX_PLAYERS / 2
        : TC_MODES[settings.tcMode ?? '1v1'].playersPerTeam
    const humansInTeam = room.members.filter(
      (m) => m.userId !== user.id && teams[m.userId] === team
    ).length
    if (humansInTeam >= perTeam) {
      return NextResponse.json(onlineErrorBody('team_full'), { status: 409 })
    }

    teams[user.id] = team
    const next: RoomSettings = { ...settings, [teamsKey]: teams }

    const { count } = await prisma.onlineRoom.updateMany({
      where: { id: roomId, status: 'waiting', gameId: room.gameId, settingsJson: room.settingsJson },
      data: { settingsJson: JSON.stringify(next) },
    })
    if (count > 0) break
    if (attempt >= WRITE_ATTEMPTS) {
      return NextResponse.json(onlineErrorBody('version_conflict'), { status: 409 })
    }
  }

  publishRoomChanged(roomId, { type: 'lobby' })

  const dto = await buildRoomDto(roomId, user.id)
  return NextResponse.json({ room: dto })
}
