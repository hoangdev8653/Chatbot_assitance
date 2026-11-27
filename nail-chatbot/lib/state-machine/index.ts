import { createServiceClient } from '@/lib/supabase/server'
import { sendTextMessage, sendTypingIndicator, sendButtonMessage } from '@/lib/facebook/send'
import type { FBQuickReply, FBButton } from '@/lib/facebook/send'
import type { Salon, Customer, Conversation, Message, CollectedData, ConversationState } from '@/types/database'
import { generateAIResponse } from '@/lib/ai/assistant'
import { validateBookingDateTime } from '@/lib/booking-validator'

// â”€â”€â”€ Rate limiting (in-memory, per PSID) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// FIX W5: Simple sliding-window rate limiter â€” max 10 messages per 60 seconds per user.
const rateLimitMap = new Map<string, number[]>()
const RATE_LIMIT_MAX = 10
const RATE_LIMIT_WINDOW_MS = 60_000

function isRateLimited(psid: string): boolean {
  const now = Date.now()
  const timestamps = (rateLimitMap.get(psid) || []).filter(t => now - t < RATE_LIMIT_WINDOW_MS)
  timestamps.push(now)
  rateLimitMap.set(psid, timestamps)
  return timestamps.length > RATE_LIMIT_MAX
}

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

  // â”€â”€â”€ 0. Rate limiting â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // FIX W5: Block spam before any DB operation
  if (isRateLimited(psid)) {
    console.warn(`[StateMachine] Rate limit hit for PSID ${psid} â€” ignoring message.`)
    return
  }

  // â”€â”€â”€ 1. Get or create customer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
          // FIX W4: removed avatar_url â€” column does not exist in migration schema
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

  // â”€â”€â”€ 2. Get or create conversation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 2.5 Inactivity Check (Session Timeout) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 3. Log incoming customer message â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 4. Check bot_paused_until & Auto-Resume â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (conversation.bot_paused_until) {
    const pausedUntil = new Date(conversation.bot_paused_until)
    if (pausedUntil > new Date()) {
      console.log(`[StateMachine] Bot paused for conversation ${conversation.id} until ${conversation.bot_paused_until}`)
      return // Bot is paused â€” do not reply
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

  // â”€â”€â”€ 4.5. Parse incoming button payload if present â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const payloadData: Partial<CollectedData> = {}
  if (payload) {
    if (payload.startsWith('PAYLOAD_CLIENT_CONFIRM_')) {
      const bookingId = payload.replace('PAYLOAD_CLIENT_CONFIRM_', '')
      
      // A postback payload must only be able to confirm the sender's current
      // booking. Do not trust the opaque booking id by itself.
      const { data: bookingDetail } = await supabase
        .from('bookings')
        .update({ status: 'confirmed' })
        .eq('id', bookingId)
        .eq('conversation_id', conversation.id)
        .eq('customer_id', customer.id)
        .eq('salon_id', salon.id)
        .select('*, customers(name)')
        .single()

      if (!bookingDetail) {
        console.warn(`[StateMachine] Rejected booking confirmation for ${bookingId}`)
        return
      }

      {
        const customerRel = bookingDetail.customers as unknown as { name?: string | null } | null
        const customerName = customerRel?.name || 'chị/anh'
        const formattedDate = new Date(bookingDetail.requested_date + 'T00:00:00').toLocaleDateString('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        })
        const confirmMsg = `Dạ ${salon.name} xin thông báo: Lịch hẹn dịch vụ ${bookingDetail.service} của chị/anh ${customerName} vào lúc ${bookingDetail.requested_time} ngày ${formattedDate} đã được xác nhận thành công rồi ạ! Hẹn gặp chị/anh tại tiệm nhé! 🥰`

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
    } else if (payload === 'PAYLOAD_SERVICES') {
      // Reply with the configured service list.
      const servicesText = salon.services && salon.services.length > 0
        ? salon.services.map(s => `💅 ${s.name}: ${s.price.toLocaleString('vi-VN')}đ`).join('\n')
        : 'Tiệm chưa cập nhật bảng giá. Vui lòng nhắn tin để hỏi thêm nhé ạ!'
      await sendTypingIndicator(psid)
      await new Promise((r) => setTimeout(r, 600))
      await sendTextMessage(
        psid,
        `🌸 Bảng giá dịch vụ của ${salon.name}:\n\n${servicesText}\n\nChị/anh muốn đặt lịch dịch vụ nào không ạ?`,
        conversation.id
      )
      return
    } else if (payload === 'PAYLOAD_ADDRESS') {
      // Reply with the salon information configured by the owner.
      const addressInfo = salon.knowledge_base
        ? salon.knowledge_base.substring(0, 500)
        : `Chị/anh vui lòng nhắn tin để hỏi địa chỉ tiệm ${salon.name} nhé ạ. Nhân viên sẽ gửi thông tin ngay!`
      await sendTypingIndicator(psid)
      await new Promise((r) => setTimeout(r, 600))
      await sendTextMessage(
        psid,
        `📍 Thông tin tiệm ${salon.name}:\n\n${addressInfo}`,
        conversation.id
      )
      return
    }
  }

  const activeCollectedData = {
    ...(conversation.collected_data || {}),
    ...payloadData
  }

  // â”€â”€â”€ 6. Fetch conversation history â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const { data: historyData } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversation.id)
    .order('created_at', { ascending: true })

  // â”€â”€â”€ 7. Generate AI Response using Prompt & Knowledge Base â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const aiResult = await generateAIResponse({
    salon,
    history: (historyData || []) as Message[],
    incomingMessage: messageText,
    collectedData: activeCollectedData,
  })

  // â”€â”€â”€ 8. Update conversation state & collected data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const updatedData = {
    ...activeCollectedData,
    ...(aiResult.booking_data || {}),
  }

  let nextState: ConversationState = conversation.state
  let needsHuman = conversation.needs_human
  const botPausedUntil = conversation.bot_paused_until

  const hasPhone = !!updatedData.phone
  const isBookingComplete = hasPhone && updatedData.service && updatedData.date && updatedData.time

  if (isBookingComplete) {
    // FIX C2 & C3: Validate date and time before creating booking
    const validation = validateBookingDateTime(salon, updatedData.date!, updatedData.time!)
    if (!validation.valid) {
      // Clear invalid date/time from collected data so bot re-asks
      updatedData.date = undefined
      updatedData.time = undefined
      await supabase
        .from('conversations')
        .update({ collected_data: updatedData, state: 'ASK_DATE' })
        .eq('id', conversation.id)
      await sendTypingIndicator(psid)
      await new Promise((r) => setTimeout(r, 600))
      await sendTextMessage(psid, `Dạ, ${validation.reason} Chị/anh vui lòng chọn lại nhé! 🙏`, conversation.id)
      return
    }

    // A named staff member cannot accept two active bookings in one slot.
    // The database unique index in migration 004 remains the race-safe guard.
    if (updatedData.staff) {
      const { data: existingStaffBooking } = await supabase
        .from('bookings')
        .select('id')
        .eq('salon_id', salon.id)
        .eq('requested_date', updatedData.date!)
        .eq('requested_time', updatedData.time!)
        .eq('preferred_staff', updatedData.staff)
        .in('status', ['pending', 'confirmed'])
        .neq('conversation_id', conversation.id)
        .maybeSingle()

      if (existingStaffBooking) {
        updatedData.time = undefined
        await supabase
          .from('conversations')
          .update({ collected_data: updatedData, state: 'ASK_TIME' })
          .eq('id', conversation.id)
        await sendTextMessage(
          psid,
          `Dạ, thợ ${updatedData.staff} đã có lịch vào khung giờ đó. Chị/anh vui lòng chọn giờ khác nhé!`,
          conversation.id
        )
        return
      }
    }

    // Use upsert to prevent duplicate bookings on Facebook webhook retries.
    // conversation_id is unique per booking â€” only one booking per conversation flow
    let bookingId = ''
    const { data: upsertedBooking, error: bookingErr } = await supabase
      .from('bookings')
      .upsert(
        {
          conversation_id: conversation.id,
          customer_id: customer.id,
          salon_id: salon.id,
          service: updatedData.service!,
          requested_date: updatedData.date!,
          requested_time: updatedData.time!,
          preferred_staff: updatedData.staff || null,
          status: 'pending',
        },
        { onConflict: 'conversation_id', ignoreDuplicates: false }
      )
      .select('id')
      .single()

    if (upsertedBooking) {
      bookingId = upsertedBooking.id
    } else {
      console.error('[StateMachine] Failed to upsert pending booking:', bookingErr)
      await sendTextMessage(
        psid,
        'Dạ, khung giờ này vừa có khách khác đặt. Chị/anh vui lòng chọn giờ khác nhé!',
        conversation.id
      )
      return
    }

    // 2. Format the date into Vietnamese (e.g. "Thá»© Báº£y, 18/07/2026")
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

    const customerName = updatedData.name ? capitalizeName(updatedData.name) : (customer.name || 'chá»‹/anh')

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

  // â”€â”€â”€ 9. Update customer info if contact data updated â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 10. Generate quick replies based on next state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 11. Send reply â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  await sendTypingIndicator(psid)
  // Small delay for typing indicator to show
  await new Promise((r) => setTimeout(r, 800))

  // FIX W3: Use proper quick_replies (not button template) for navigation choices.
  // Button template is only for confirm/cancel at booking summary.
  // Quick replies render better on mobile and disappear after tap.
  if (quickReplies.length > 0) {
    await sendTextMessage(psid, aiResult.reply, conversation.id, quickReplies)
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
