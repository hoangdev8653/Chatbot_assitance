import type { StateContext, HandlerResult } from '../states'

/**
 * Extracts a Vietnamese phone number from text.
 * Supports: 10-digit starting with 0, or +84 prefix.
 */
function extractPhone(text: string): string | null {
  // Remove spaces, dashes
  const cleaned = text.replace(/[\s\-\.]/g, '')

  // +84 prefix → convert to 0
  const normalized = cleaned.replace(/^\+84/, '0')

  // Must be 10 digits starting with 0
  const match = normalized.match(/0[3-9]\d{8}/)
  if (match) return match[0]

  return null
}

/**
 * Extracts a name from the message.
 * Heuristic: remove phone numbers and common filler words to get the name.
 */
function extractName(text: string): string | null {
  const phoneRegex = /(\+84|0)[0-9][\d\s\-\.]{8,}/g
  let cleaned = text.replace(phoneRegex, '').trim()

  // Remove common connectors
  const fillers = ['tên', 'là', 'mình', 'em', 'chị', 'anh', 'số', 'điện thoại', 'dt', 'phone', ',', '.']
  for (const f of fillers) {
    cleaned = cleaned.replace(new RegExp(`\\b${f}\\b`, 'gi'), '').trim()
  }

  // Capitalize first letters
  cleaned = cleaned
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')

  return cleaned.length >= 2 ? cleaned : null
}


export function handleAskContact(ctx: StateContext): HandlerResult | null {
  const msg = ctx.message

  const phone = extractPhone(msg)
  if (!phone) {
    // No valid phone found — return null for OOB check
    return null
  }

  // Try to extract name from same message
  const name = extractName(msg) || ctx.customer.name || 'Khách'

  return {
    reply: `Dạ, tiệm đã ghi nhận thông tin của ${name} (SĐT: ${phone}) rồi ạ! 📝\n\nTiệm sẽ tóm tắt lại thông tin đặt lịch cho chị/anh nhé!`,
    nextState: 'CONFIRM_SUMMARY',
    dataUpdate: { name, phone },
  }
}
