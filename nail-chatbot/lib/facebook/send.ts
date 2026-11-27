import { createServiceClient } from '@/lib/supabase/server'

const FB_GRAPH_URL = 'https://graph.facebook.com/v19.0'

export interface FBQuickReply {
  content_type: 'text'
  title: string
  payload: string
  image_url?: string
}

interface FacebookTextMessage {
  text: string
  quick_replies?: FBQuickReply[]
}

/**
 * Sends a text message to a Facebook user via the Send API.
 * Logs the sent message to the `messages` table.
 *
 * @param psid  Facebook Page-Scoped User ID (recipient)
 * @param text  Message text to send
 * @param conversationId  Supabase conversation ID (for logging)
 * @param quickReplies Optional quick reply buttons to attach
 */
export async function sendTextMessage(
  psid: string,
  text: string,
  conversationId: string,
  quickReplies?: FBQuickReply[]
): Promise<void> {
  const pageToken = process.env.FB_PAGE_ACCESS_TOKEN
  if (!pageToken) {
    throw new Error('[FB Send] FB_PAGE_ACCESS_TOKEN is not configured')
  }

  const messageData: FacebookTextMessage = { text }
  if (quickReplies && quickReplies.length > 0) {
    messageData.quick_replies = quickReplies
  }

  const body = JSON.stringify({
    recipient: { id: psid },
    message: messageData,
    messaging_type: 'RESPONSE',
  })

  // Attempt send with 1 retry on network failure
  let lastError: Error | null = null
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${FB_GRAPH_URL}/me/messages?access_token=${pageToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      })

      if (!res.ok) {
        const errBody = await res.text()
        throw new Error(`Facebook API error ${res.status}: ${errBody}`)
      }

      // Success — log message to DB
      const supabase = createServiceClient()
      const { error: dbErr } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        sender: 'bot',
        content: text,
      })
      if (dbErr) {
        console.error('[FB Send] Failed to log bot message to DB:', dbErr)
      }
      return
    } catch (err) {
      lastError = err as Error
      if (attempt < 2) {
        console.warn(`[FB Send] Attempt ${attempt} failed, retrying...`, err)
        await new Promise((r) => setTimeout(r, 1000))
      }
    }
  }

  console.error('[FB Send] All attempts failed:', lastError)
  throw lastError
}

/**
 * Marks the "sender action" (typing indicator) for UX feedback.
 */
export async function sendTypingIndicator(psid: string): Promise<void> {
  const pageToken = process.env.FB_PAGE_ACCESS_TOKEN
  if (!pageToken) return

  try {
    await fetch(`${FB_GRAPH_URL}/me/messages?access_token=${pageToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: psid },
        sender_action: 'typing_on',
      }),
    })
  } catch {
    // Non-critical — ignore errors
  }
}

export interface FBButton {
  type: 'postback'
  title: string
  payload: string
}

/**
 * Sends a Button Template message (vertical buttons stacked on top of each other) to a Facebook user.
 * Max 3 buttons allowed by Facebook.
 */
export async function sendButtonMessage(
  psid: string,
  text: string,
  buttons: FBButton[],
  conversationId: string
): Promise<void> {
  const pageToken = process.env.FB_PAGE_ACCESS_TOKEN
  if (!pageToken) {
    throw new Error('[FB Send] FB_PAGE_ACCESS_TOKEN is not configured')
  }

  const body = JSON.stringify({
    recipient: { id: psid },
    message: {
      attachment: {
        type: 'template',
        payload: {
          template_type: 'button',
          text,
          buttons: buttons.slice(0, 3)
        }
      }
    },
    messaging_type: 'RESPONSE',
  })

  // Attempt send with 1 retry on network failure
  let lastError: Error | null = null
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${FB_GRAPH_URL}/me/messages?access_token=${pageToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      })

      if (!res.ok) {
        const errBody = await res.text()
        throw new Error(`Facebook API error ${res.status}: ${errBody}`)
      }

      // Success — log message to DB
      const supabase = createServiceClient()
      const { error: dbErr } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        sender: 'bot',
        content: text,
      })
      if (dbErr) {
        console.error('[FB Send] Failed to log bot message to DB:', dbErr)
      }
      return
    } catch (err) {
      lastError = err as Error
      if (attempt < 2) {
        console.warn(`[FB Send] Attempt ${attempt} failed, retrying...`, err)
        await new Promise((r) => setTimeout(r, 1000))
      }
    }
  }

  console.error('[FB Send] All attempts failed:', lastError)
  throw lastError
}
