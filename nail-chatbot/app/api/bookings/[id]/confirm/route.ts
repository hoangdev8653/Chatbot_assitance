import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { sendTextMessage } from '@/lib/facebook/send'
import { format } from 'date-fns'
import { writeAuditLog } from '@/lib/audit'
import { isSameOriginRequest } from '@/lib/security/same-origin'

interface BookingCustomer {
  fb_psid: string | null
  name: string | null
}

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

  // Verify the booking belongs to the user's salon and fetch customer profile
  const { data: bookingDetail } = await supabase
    .from('bookings')
    .select('*, customers(fb_psid, name)')
    .eq('id', id)
    .single()

  if (!bookingDetail) {
    return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
  }

  const { data: salon } = await supabase
    .from('salons')
    .select('id, name')
    .eq('id', bookingDetail.salon_id)
    .eq('owner_id', user.id)
    .single()

  if (!salon) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  // Update booking status
  const { error: bookingErr } = await supabase
    .from('bookings')
    .update({ status: 'confirmed' })
    .eq('id', id)

  if (bookingErr) {
    return NextResponse.json({ error: bookingErr.message }, { status: 500 })
  }

  await writeAuditLog({
    salonId: salon.id,
    actorId: user.id,
    action: 'booking.confirmed',
    entityType: 'booking',
    entityId: id,
  })

  // Update conversation state to DONE and turn off needs_human cờ
  if (bookingDetail.conversation_id) {
    await supabase
      .from('conversations')
      .update({
        state: 'DONE',
        needs_human: false,
        bot_paused_until: null,
      })
      .eq('id', bookingDetail.conversation_id)
  }

  // Send Facebook confirmation notification to customer
  const customer = bookingDetail.customers as unknown as BookingCustomer | null
  const fbPsid = customer?.fb_psid
  if (fbPsid) {
    const customerName = customer.name || 'chị/anh'
    const formattedDate = format(new Date(bookingDetail.requested_date + 'T00:00:00'), 'dd/MM/yyyy')
    const confirmMsg = `Dạ ${salon.name} xin thông báo: Lịch hẹn dịch vụ ${bookingDetail.service} của chị/anh ${customerName} vào lúc ${bookingDetail.requested_time} ngày ${formattedDate} đã được xác nhận thành công rồi ạ! Hẹn gặp chị/anh tại tiệm nhé! 🥰`

    try {
      await sendTextMessage(fbPsid, confirmMsg, bookingDetail.conversation_id)
    } catch (err) {
      console.error('[FB Notify] Failed to send booking confirmation to customer:', err)
    }
  }

  // Redirect back to the conversation page
  return NextResponse.redirect(new URL('/bookings', request.url), { status: 303 })
}
