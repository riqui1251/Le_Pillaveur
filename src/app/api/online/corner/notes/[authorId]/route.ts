import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth-server'
import { apiError, withApiRoute } from '@/lib/api-route'

/** Range un mot reçu : il quitte le comptoir. Déjà rangé (autre appareil) : rien à redire. */
export const DELETE = withApiRoute(
  'online/corner/notes DELETE',
  async (_request: Request, { params }: { params: Promise<{ authorId: string }> }) => {
    const user = await getCurrentUser()
    if (!user) return apiError('auth_required', 401)
    const { authorId } = await params
    await prisma.cornerNote.deleteMany({ where: { ownerId: user.id, authorId } })
    return NextResponse.json({ ok: true })
  }
)
