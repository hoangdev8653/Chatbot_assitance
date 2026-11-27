import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import { isSameOriginRequest } from '@/lib/security/same-origin'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 })
  }

  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Verify the conversation belongs to the user's salon
  const { data: conversation } = await supabase
    .from('conversations')
    .select('salon_id')
    .eq('id', id)
    .single()

  if (!conversation) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
  }

  const { data: salon } = await supabase
    .from('salons')
    .select('id')
    .eq('id', conversation.salon_id)
    .eq('owner_id', user.id)
    .single()

  if (!salon) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  // Update conversation: set needs_human = false, state = GREETING, bot_paused_until = null
  const { error } = await supabase
    .from('conversations')
    .update({
      state: 'GREETING',
      needs_human: false,
      bot_paused_until: null,
    })
    .eq('id', id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  await writeAuditLog({
    salonId: salon.id,
    actorId: user.id,
    action: 'conversation.resumed',
    entityType: 'conversation',
    entityId: id,
  })

  // Redirect back to the conversation page
  return NextResponse.redirect(new URL(`/conversations/${id}`, request.url), { status: 303 })
}
