import { createServiceClient } from '@/lib/supabase/server'
import { sendTextMessage, sendTypingIndicator, sendButtonMessage } from '@/lib/facebook/send'
import type { FBQuickReply, FBButton } from '@/lib/facebook/send'
import type { Salon, Customer, Conversation, Message, CollectedData, ConversationState } from '@/types/database'
import { generateAIResponse } from '@/lib/ai/assistant'

/**
 * Main entry point for state machine processing.
 * Called whenever a customer sends a message.
 */
export async function processMessage(params: {
  psid: string
  messageText: string
  payload?: string | null
  mid?: string | null
  salon: Salon
}): Promise<void> {
  const { psid, messageText, payload, mid, salon } = params
  const supabase = createServiceClient()

  // ─── 1. Get or create customer ────────────────────────────────────────────
  let customer: Customer
  {
    const { data: existing } = await supabase
      .from('customers')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('fb_psid', psid)
      .single()

    if (existing) {
      customer = existing as Customer
    } else {
      const { data: created, error } = await supabase
        .from('customers')
        .insert({
          salon_id: salon.id,
          fb_psid: psid,
          name: 'Khách ẩn danh',
          avatar_url: null,
        })
        .select()
        .single()
      if (error || !created) {
        console.error('[StateMachine] Failed to create customer:', error)
        return
      }
      customer = created as Customer
    }
  }

  // ─── 2. Get or create conversation ────────────────────────────────────────
  let conversation: Conversation
  {
    // Find the most recent non-DONE conversation for this customer+salon
    const { data: existing } = await supabase
      .from('conversations')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('customer_id', customer.id)
      .not('state', 'eq', 'DONE')
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (existing) {
      conversation = existing as Conversation
    } else {
      const { data: created, error } = await supabase
        .from('conversations')
        .insert({
          salon_id: salon.id,
          customer_id: customer.id,
          state: 'GREETING',
          collected_data: {},
        })
        .select()
        .single()
      if (error || !created) {
        console.error('[StateMachine] Failed to create conversation:', error)
        return
      }
      conversation = created as Conversation
    }
  }

  // ─── 2.5 Inactivity Check (Session Timeout) ────────────────────────────────
  // If the conversation is inactive for >24 hours, automatically reset to GREETING
  if (conversation.state !== 'DONE') {
    const lastUpdated = new Date(conversation.updated_at)
    const hoursDiff = (Date.now() - lastUpdated.getTime()) / (1000 * 60 * 60)
    if (hoursDiff > 24) {
      console.log(`[StateMachine] Resetting conversation ${conversation.id} state to GREETING due to ${hoursDiff.toFixed(1)}h inactivity.`)
      const { data: resetConv } = await supabase
        .from('conversations')
        .update({
          state: 'GREETING',
          collected_data: {},
          needs_human: false,
          bot_paused_until: null
        })
        .eq('id', conversation.id)
        .select()
        .single()
      
      if (resetConv) {
        conversation = resetConv as Conversation
      }
    }
  }

  // ─── 3. Log incoming customer message ─────────────────────────────────────
  // Insert with fb_mid to prevent Facebook Webhook duplicate retries
  const { error: insertErr } = await supabase.from('messages').insert({
    conversation_id: conversation.id,
    sender: 'customer',
    content: messageText,
    fb_mid: mid || null
  })

  if (insertErr) {
    if (insertErr.code === '23505') {
      console.log(`[StateMachine] Duplicate message detected (mid: ${mid}). Aborting bot reply.`)
      return
    }
    console.error('[StateMachine] Failed to insert customer message:', insertErr)
  }

  // ─── 4. Check bot_paused_until & Auto-Resume ──────────────────────────────
  if (conversation.bot_paused_until) {
    const pausedUntil = new Date(conversation.bot_paused_until)
    if (pausedUntil > new Date()) {
      console.log(`[StateMachine] Bot paused for conversation ${conversation.id} until ${conversation.bot_paused_until}`)
      return // Bot is paused — do not reply
    } else {
      // Pause has expired! Auto-resume the bot by resetting NEEDS_HUMAN state
      if (conversation.state === 'NEEDS_HUMAN' || conversation.needs_human) {
        console.log(`[StateMachine] Bot pause expired for conversation ${conversation.id}. Resuming bot...`)
        const { data: updatedConv, error } = await supabase
          .from('conversations')
          .update({
            state: 'GREETING',
            needs_human: false,
            bot_paused_until: null,
          })
          .eq('id', conversation.id)
          .select()
          .single()

        if (!error && updatedConv) {
          conversation = updatedConv as Conversation
        } else {
          console.error('[StateMachine] Failed to auto-resume conversation:', error)
        }
      }
    }
  }

  // Trigger typing indicator immediately to show the customer the bot is processing/reading
  await sendTypingIndicator(psid)

  // Note: We removed the check that exits early if state === 'NEEDS_HUMAN'
  // so the bot continues to answer in-scope questions unless manually paused.

  // ─── 4.5. Parse incoming button payload if present ────────────────────────
  const payloadData: Partial<CollectedData> = {}
  if (payload) {
    if (payload.startsWith('PAYLOAD_CLIENT_CONFIRM_')) {
      const bookingId = payload.replace('PAYLOAD_CLIENT_CONFIRM_', '')
      
      // Update booking status in database to confirmed
      await supabase
        .from('bookings')
        .update({ status: 'confirmed' })
        .eq('id', bookingId)

      // Retrieve booking details to format success response message
      const { data: bookingDetail } = await supabase
        .from('bookings')
        .select('*, customers(name)')
        .eq('id', bookingId)
        .single()

      if (bookingDetail) {
        const customerName = (bookingDetail.customers as any)?.name || 'chị/anh'
        const formattedDate = new Date(bookingDetail.requested_date + 'T00:00:00').toLocaleDateString('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        })
        const confirmMsg = `Dạ tiệm nail Thể Thao - H7 xin thông báo: Lịch hẹn dịch vụ ${bookingDetail.service} của chị/anh ${customerName} vào lúc ${bookingDetail.requested_time} ngày ${formattedDate} đã được xác nhận thành công rồi ạ! Hẹn gặp chị/anh tại tiệm nhé! 🥰`

        await sendTextMessage(psid, confirmMsg, conversation.id)
      }

      // Update conversation state to DONE
      await supabase
        .from('conversations')
        .update({
          state: 'DONE',
          needs_human: false,
          bot_paused_until: null
        })
        .eq('id', conversation.id)

      return
    }

    if (payload.startsWith('PAYLOAD_SERVICE_')) {
      const serviceName = payload.replace('PAYLOAD_SERVICE_', '')
      if (serviceName !== 'Other') {
        payloadData.service = serviceName
      }
    } else if (payload.startsWith('PAYLOAD_DATE_')) {
      const dateVal = payload.replace('PAYLOAD_DATE_', '')
      if (dateVal !== 'Other') {
        let activeDate = dateVal
        if (dateVal === 'Saturday' || dateVal === 'Sunday') {
          const d = new Date()
          const dayNum = dateVal === 'Saturday' ? 6 : 0
          const currentDay = d.getDay()
          const distance = (dayNum + 7 - currentDay) % 7
          d.setDate(d.getDate() + (distance === 0 ? 7 : distance))
          const dd = String(d.getDate()).padStart(2, '0')
          const mm = String(d.getMonth() + 1).padStart(2, '0')
          activeDate = `${d.getFullYear()}-${mm}-${dd}`
        }
        payloadData.date = activeDate
      }
    } else if (payload.startsWith('PAYLOAD_TIME_')) {
      const timeVal = payload.replace('PAYLOAD_TIME_', '')
      if (timeVal !== 'Other') {
        payloadData.time = timeVal
      }
    } else if (payload === 'PAYLOAD_START_BOOKING') {
      // Restart booking
      conversation.collected_data = {}
      conversation.state = 'GREETING'
    }
  }

  const activeCollectedData = {
    ...(conversation.collected_data || {}),
    ...payloadData
  }

  // ─── 6. Fetch conversation history ────────────────────────────────────────
  const { data: historyData } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversation.id)
    .order('created_at', { ascending: true })

  // ─── 7. Generate AI Response using Prompt & Knowledge Base ────────────────
  const aiResult = await generateAIResponse({
    salon,
    history: (historyData || []) as Message[],
    incomingMessage: messageText,
    collectedData: activeCollectedData,
  })

  // ─── 8. Update conversation state & collected data ───────────────────────
  const updatedData = {
    ...activeCollectedData,
    ...(aiResult.booking_data || {}),
  }

  let nextState: ConversationState = conversation.state
  let needsHuman = conversation.needs_human
  let botPausedUntil = conversation.bot_paused_until

  const hasPhone = !!updatedData.phone
  const isBookingComplete = hasPhone && updatedData.service && updatedData.date && updatedData.time

  if (isBookingComplete) {
    // 1. Create or retrieve the pending booking record
    let bookingId = ''
    const { data: existingBooking } = await supabase
      .from('bookings')
      .select('id')
      .eq('conversation_id', conversation.id)
      .single()

    if (existingBooking) {
      bookingId = existingBooking.id
    } else {
      const { data: createdBooking, error: bookingErr } = await supabase
        .from('bookings')
        .insert({
          conversation_id: conversation.id,
          customer_id: customer.id,
          salon_id: salon.id,
          service: updatedData.service!,
          requested_date: updatedData.date!,
          requested_time: updatedData.time!,
          preferred_staff: updatedData.staff || null,
          status: 'pending',
        })
        .select()
        .single()
      if (createdBooking) {
        bookingId = createdBooking.id
      } else {
        console.error('[StateMachine] Failed to insert pending booking:', bookingErr)
      }
    }

    // 2. Format the date into Vietnamese (e.g. "Thứ Bảy, 18/07/2026")
    let formattedDate = updatedData.date!
    try {
      const bookingDate = new Date(updatedData.date! + 'T00:00:00')
      formattedDate = bookingDate.toLocaleDateString('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      })
    } catch (err) {
      console.error('[StateMachine] Date formatting error:', err)
    }

    const customerName = updatedData.name ? capitalizeName(updatedData.name) : (customer.name || 'chị/anh')

    // 3. Construct summary text with newlines for readability (each item on a separate line)
    const summaryText = `Dạ, em xin tóm tắt lại lịch hẹn của chị/anh ${customerName}:
💅 Dịch vụ: ${updatedData.service}
📅 Ngày: ${formattedDate} lúc ${updatedData.time}
📞 SĐT: ${updatedData.phone}

Chị/anh vui lòng kiểm tra lại thông tin và bấm nút bên dưới để xác nhận đặt lịch nhé! 👇`

    // 4. Send Facebook Button Template
    const fbButtons: FBButton[] = [
      {
        type: 'postback',
        title: '✅ Xác nhận đặt lịch',
        payload: `PAYLOAD_CLIENT_CONFIRM_${bookingId}`,
      },
      {
        type: 'postback',
        title: '❌ Hủy / Đổi thông tin',
        payload: 'PAYLOAD_START_BOOKING',
      }
    ]

    await sendButtonMessage(psid, summaryText, fbButtons, conversation.id)

    // Save changes to database (state becomes CONFIRM_SUMMARY)
    await supabase
      .from('conversations')
      .update({
        state: 'CONFIRM_SUMMARY',
        collected_data: updatedData,
        needs_human: true, // Show alert on dashboard so staff knows a booking is pending confirmation
      })
      .eq('id', conversation.id)

    // Update customer info if name or phone changed
    if (updatedData.name || updatedData.phone) {
      const capitalizedName = updatedData.name ? capitalizeName(updatedData.name) : null
      await supabase
        .from('customers')
        .update({
          ...(capitalizedName ? { name: capitalizedName } : {}),
          ...(updatedData.phone ? { phone: updatedData.phone } : {}),
        })
        .eq('id', customer.id)
    }

    return
  } else if (aiResult.transfer_to_staff) {
    nextState = 'NEEDS_HUMAN'
    needsHuman = true
    // Note: Do not pause the bot automatically. Only staff message pauses the bot.
  } else {
    // Structured state transitions based on what is missing
    const isBookingActive = !!updatedData.service || !!updatedData.date || !!updatedData.time || !!updatedData.phone || payload === 'PAYLOAD_START_BOOKING'
    if (isBookingActive) {
      if (!updatedData.service) {
        nextState = 'ASK_SERVICE'
      } else if (!updatedData.date) {
        nextState = 'ASK_DATE'
      } else if (!updatedData.time) {
        nextState = 'ASK_TIME'
      } else if (!updatedData.phone) {
        nextState = 'ASK_CONTACT'
      }
    }
  }

  // Save changes to database
  await supabase
    .from('conversations')
    .update({
      state: nextState,
      collected_data: updatedData,
      needs_human: needsHuman,
      bot_paused_until: botPausedUntil,
    })
    .eq('id', conversation.id)

  // ─── 9. Update customer info if contact data updated ──────────────────────
  if (updatedData.name || updatedData.phone) {
    const capitalizedName = updatedData.name ? capitalizeName(updatedData.name) : null
    await supabase
      .from('customers')
      .update({
        ...(capitalizedName ? { name: capitalizedName } : {}),
        ...(updatedData.phone ? { phone: updatedData.phone } : {}),
      })
      .eq('id', customer.id)
  }

  // ─── 10. Generate quick replies based on next state ──────────────────────
  const quickReplies: FBQuickReply[] = []
  
  if (nextState === 'GREETING') {
    quickReplies.push(
      { content_type: 'text', title: '📅 Đặt lịch hẹn', payload: 'PAYLOAD_START_BOOKING' },
      { content_type: 'text', title: '💅 Bảng giá dịch vụ', payload: 'PAYLOAD_SERVICES' },
      { content_type: 'text', title: '📍 Địa chỉ & Chỉ đường', payload: 'PAYLOAD_ADDRESS' }
    )
  } else if (nextState === 'ASK_SERVICE') {
    const activeServices = salon.services || []
    if (activeServices.length <= 3) {
      activeServices.forEach((s) => {
        quickReplies.push({
          content_type: 'text',
          title: s.name.substring(0, 20),
          payload: `PAYLOAD_SERVICE_${s.name}`,
        })
      })
    } else {
      activeServices.slice(0, 2).forEach((s) => {
        quickReplies.push({
          content_type: 'text',
          title: s.name.substring(0, 20),
          payload: `PAYLOAD_SERVICE_${s.name}`,
        })
      })
      quickReplies.push({
        content_type: 'text',
        title: 'Dịch vụ khác...',
        payload: 'PAYLOAD_SERVICE_Other',
      })
    }
  } else if (nextState === 'ASK_DATE') {
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(today.getDate() + 1)
    
    const formatDay = (d: Date) => {
      const dd = String(d.getDate()).padStart(2, '0')
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      return `${d.getFullYear()}-${mm}-${dd}`
    }

    quickReplies.push(
      { content_type: 'text', title: 'Hôm nay', payload: `PAYLOAD_DATE_${formatDay(today)}` },
      { content_type: 'text', title: 'Ngày mai', payload: `PAYLOAD_DATE_${formatDay(tomorrow)}` },
      { content_type: 'text', title: 'Chọn ngày khác...', payload: 'PAYLOAD_DATE_Other' }
    )
  } else if (nextState === 'ASK_TIME') {
    quickReplies.push(
      { content_type: 'text', title: '09:00 sáng', payload: 'PAYLOAD_TIME_09:00' },
      { content_type: 'text', title: '14:00 chiều', payload: 'PAYLOAD_TIME_14:00' },
      { content_type: 'text', title: 'Chọn giờ khác...', payload: 'PAYLOAD_TIME_Other' }
    )
  }

  // ─── 11. Send reply ───────────────────────────────────────────────────────
  await sendTypingIndicator(psid)
  // Small delay for typing indicator to show
  await new Promise((r) => setTimeout(r, 800))

  if (quickReplies.length > 0) {
    const fbButtons: FBButton[] = quickReplies.map((qr) => ({
      type: 'postback',
      title: qr.title,
      payload: qr.payload,
    }))
    await sendButtonMessage(psid, aiResult.reply, fbButtons, conversation.id)
  } else {
    await sendTextMessage(psid, aiResult.reply, conversation.id)
  }
}

/**
 * Called when the page owner sends a message manually via Messenger.
 * Sets bot_paused_until to 60 minutes from now for the relevant conversation.
 */
export async function handleStaffMessage(params: {
  customerPsid: string
  staffMessageText: string
  salon: Salon
}): Promise<void> {
  const { customerPsid, staffMessageText, salon } = params
  const supabase = createServiceClient()
  const pauseMinutes = 60

  // Find customer
  const { data: customer } = await supabase
    .from('customers')
    .select('id')
    .eq('salon_id', salon.id)
    .eq('fb_psid', customerPsid)
    .single()

  if (!customer) return

  // Find active conversation
  const { data: conv } = await supabase
    .from('conversations')
    .select('id')
    .eq('salon_id', salon.id)
    .eq('customer_id', customer.id)
    .not('state', 'eq', 'DONE')
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (!conv) return

  // Set pause and log staff message
  const pauseUntil = new Date(Date.now() + pauseMinutes * 60 * 1000)

  await Promise.all([
    supabase
      .from('conversations')
      .update({ bot_paused_until: pauseUntil.toISOString() })
      .eq('id', conv.id),
    supabase.from('messages').insert({
      conversation_id: conv.id,
      sender: 'staff',
      content: staffMessageText,
    }),
  ])

  console.log(`[StateMachine] Bot paused for conversation ${conv.id} until ${pauseUntil.toISOString()}`)
}

/**
 * Helper to capitalize the first letter of each word in a string.
 */
function capitalizeName(name: string): string {
  if (!name) return name
  return name
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}
