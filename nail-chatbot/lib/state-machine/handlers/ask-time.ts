import type { StateContext, HandlerResult } from '../states'

/**
 * Parses Vietnamese time expressions.
 * Supports: "9h", "9 giờ", "9 giờ sáng", "14h30", "2 giờ chiều", "15:30"
 */
function parseVietnameseTime(input: string): string | null {
  const msg = input.toLowerCase().trim()

  // HH:MM format
  const colonMatch = msg.match(/(\d{1,2}):(\d{2})/)
  if (colonMatch) {
    const h = parseInt(colonMatch[1])
    const m = parseInt(colonMatch[2])
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    }
  }

  // "Xh" or "X giờ" with optional minutes and am/pm
  const timeMatch = msg.match(/(\d{1,2})\s*(?:h|giờ|gio)\s*(\d{1,2})?\s*(sáng|sang|chiều|chieu|tối|toi)?/)
  if (timeMatch) {
    let h = parseInt(timeMatch[1])
    const m = timeMatch[2] ? parseInt(timeMatch[2]) : 0
    const period = timeMatch[3] || ''

    // Adjust for PM periods
    if ((period.includes('chiều') || period.includes('chieu') || period.includes('tối') || period.includes('toi')) && h < 12) {
      h += 12
    }
    // "sáng" with hour > 12 is unusual, keep as-is
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    }
  }

  // Lone number like "9" or "14"
  const numMatch = msg.match(/^(\d{1,2})$/)
  if (numMatch) {
    const h = parseInt(numMatch[1])
    if (h >= 6 && h <= 23) {
      return `${String(h).padStart(2, '0')}:00`
    }
  }

  return null
}

/**
 * ASK_TIME state handler.
 */
export function handleAskTime(ctx: StateContext): HandlerResult | null {
  const parsed = parseVietnameseTime(ctx.message)

  if (!parsed) {
    return null // Cannot parse — trigger OOB check
  }

  return {
    reply: `Dạ, tiệm ghi nhận lúc ${parsed} rồi ạ! ⏰\n\nChị/anh có thợ quen muốn chỉ định không ạ? Nếu không có, tiệm sẽ sắp xếp thợ phù hợp nhé! 😊`,
    nextState: 'ASK_STAFF',
    dataUpdate: { time: parsed },
  }
}
