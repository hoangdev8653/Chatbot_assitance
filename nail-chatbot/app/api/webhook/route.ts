import { after, NextRequest, NextResponse } from 'next/server'
import { verifyFacebookSignature } from '@/lib/facebook/verify'
import { processMessage, handleStaffMessage } from '@/lib/state-machine'
import { createServiceClient } from '@/lib/supabase/server'
import type { Salon } from '@/types/database'

// ─── GET: Facebook webhook verification ──────────────────────────────────────
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)

  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (mode === 'subscribe' && token === process.env.FB_VERIFY_TOKEN) {
    console.log('[Webhook] Webhook verified successfully')
    return new NextResponse(challenge, { status: 200 })
  }

  console.warn('[Webhook] Webhook verification failed')
  return new NextResponse('Forbidden', { status: 403 })
}

// ─── POST: Handle incoming events from Facebook ───────────────────────────────
export async function POST(request: NextRequest) {
  // Read raw body for signature verification
  const rawBody = await request.text()
  const signature = request.headers.get('x-hub-signature-256')

  // Verify signature
  if (!verifyFacebookSignature(rawBody, signature)) {
    console.warn('[Webhook] Invalid signature — request rejected')
    return new NextResponse('Invalid signature', { status: 401 })
  }

  let body: FacebookWebhookBody
  try {
    body = JSON.parse(rawBody)
  } catch {
    return new NextResponse('Invalid JSON', { status: 400 })
  }

  // Facebook expects a 200 OK immediately — process async
  if (body.object !== 'page') {
    return new NextResponse('OK', { status: 200 })
  }

  // `after` is the Next.js-supported way to extend the request lifetime after
  // returning Facebook's acknowledgement, including on Vercel serverless.
  after(async () => {
    try {
      await processWebhookEntries(body.entry)
    } catch (err) {
      console.error('[Webhook] Error processing entries:', err)
    }
  })

  return new NextResponse('EVENT_RECEIVED', { status: 200 })
}

// ─── Event processing ──────────────────────────────────────────────────────────

async function processWebhookEntries(entries: FacebookEntry[]) {
  const supabase = createServiceClient()

  for (const entry of entries) {
    const pageId = entry.id

    // Load salon by fb_page_id
    const { data: salon, error } = await supabase
      .from('salons')
      .select('*')
      .eq('fb_page_id', pageId)
      .single()

    if (error || !salon) {
      console.warn(`[Webhook] No salon found for page_id ${pageId}`)
      continue
    }

    for (const event of entry.messaging) {
      const senderId = event.sender.id
      const recipientId = event.recipient.id

      const messageText = event.message?.text || ''
      const quickReplyPayload = event.message?.quick_reply?.payload
      const postbackPayload = event.postback?.payload
      const payload = quickReplyPayload || postbackPayload || null

      // Only process text messages or button/quick reply clicks
      if (!messageText && !payload) continue

      // ─── Detect if this is a staff/page message ────────────────────────
      // When the page owner replies via Messenger, the sender.id === page_id
      // and recipient.id === customer psid
      const isPageMessage = senderId === pageId

      if (isPageMessage) {
        // Staff manually sent a message — pause the bot for this conversation
        const customerPsid = recipientId
        await handleStaffMessage({
          customerPsid,
          staffMessageText: messageText,
          salon: salon as Salon,
        })
      } else {
        // Regular customer message
        const customerPsid = senderId
        await processMessage({
          psid: customerPsid,
          messageText: messageText || (event.postback?.title || 'Click button'),
          payload,
          mid: event.message?.mid || null,
          salon: salon as Salon,
        })
      }
    }
  }
}

// ─── Facebook Webhook Types ────────────────────────────────────────────────────

interface FacebookWebhookBody {
  object: string
  entry: FacebookEntry[]
}

interface FacebookEntry {
  id: string  // page_id
  time: number
  messaging: FacebookMessagingEvent[]
}

interface FacebookMessagingEvent {
  sender: { id: string }
  recipient: { id: string }
  timestamp: number
  message?: {
    mid: string
    text?: string
    attachments?: unknown[]
    is_echo?: boolean
    quick_reply?: {
      payload: string
    }
  }
  postback?: {
    title: string
    payload: string
  }
}
