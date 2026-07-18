import type { StateContext, HandlerResult } from '../states'
import { parse, isValid, isAfter, startOfDay, addDays } from 'date-fns'
import { vi } from 'date-fns/locale'
import { format } from 'date-fns'

/**
 * Attempts to parse a Vietnamese date expression.
 * Supports:
 *  - "20/7", "20/07", "20-7", "20/7/2025"
 *  - "thứ 2", "thứ ba", "thứ tư", ... (next occurrence)
 *  - "hôm nay", "ngày mai", "tuần sau"
 */
function parseVietnameseDate(input: string): Date | null {
  const msg = input.toLowerCase().trim()
  const today = startOfDay(new Date())

  // Relative dates
  if (msg.includes('hôm nay') || msg.includes('hom nay')) {
    return today
  }
  if (msg.includes('ngày mai') || msg.includes('ngay mai') || msg.includes('mai')) {
    return addDays(today, 1)
  }

  // Day of week (Vietnamese)
  const dayMap: Record<string, number> = {
    'thứ 2': 1, 'thứ hai': 1, 'thu 2': 1, 'thu hai': 1,
    'thứ 3': 2, 'thứ ba': 2, 'thu 3': 2, 'thu ba': 2,
    'thứ 4': 3, 'thứ tư': 3, 'thu 4': 3, 'thu tu': 3,
    'thứ 5': 4, 'thứ năm': 4, 'thu 5': 4, 'thu nam': 4,
    'thứ 6': 5, 'thứ sáu': 5, 'thu 6': 5, 'thu sau': 5,
    'thứ 7': 6, 'thứ bảy': 6, 'thu 7': 6, 'thu bay': 6,
    'chủ nhật': 0, 'chu nhat': 0, 'cn': 0,
  }

  for (const [key, dayOfWeek] of Object.entries(dayMap)) {
    if (msg.includes(key)) {
      const todayDow = today.getDay()
      let daysUntil = dayOfWeek - todayDow
      if (daysUntil <= 0) daysUntil += 7
      return addDays(today, daysUntil)
    }
  }

  // Numeric formats: dd/MM, dd/MM/yyyy, dd-MM-yyyy
  const formats = ['d/M/yyyy', 'dd/MM/yyyy', 'd/M', 'dd/MM', 'd-M-yyyy', 'dd-MM-yyyy']
  for (const fmt of formats) {
    try {
      const refYear = today.getFullYear()
      const withYear = msg.includes('/') && msg.split('/').length === 2
        ? `${msg}/${refYear}`
        : msg
      const parsed = parse(withYear, fmt.includes('yyyy') ? fmt : `${fmt}/yyyy`, new Date())
      if (isValid(parsed)) {
        return startOfDay(parsed)
      }
    } catch {
      // Try next format
    }
  }

  return null
}

/**
 * ASK_DATE state handler.
 */
export function handleAskDate(ctx: StateContext): HandlerResult | null {
  const parsed = parseVietnameseDate(ctx.message)
  const today = startOfDay(new Date())

  if (!parsed) {
    return null // Cannot parse — trigger OOB check
  }

  // Don't allow booking in the past
  if (isAfter(today, parsed)) {
    return {
      reply: 'Dạ ngày đó đã qua rồi ạ. Chị/anh muốn đặt vào ngày nào sắp tới ạ? 😊',
      nextState: 'ASK_DATE',
    }
  }

  const dateStr = format(parsed, 'yyyy-MM-dd')
  const displayDate = format(parsed, 'EEEE, dd/MM/yyyy', { locale: vi })

  return {
    reply: `Dạ, tiệm ghi nhận ngày ${displayDate} rồi ạ! 📅\n\nChị/anh muốn đến vào khung giờ nào ạ? (Ví dụ: 9 giờ sáng, 2 giờ chiều, 15:30...)`,
    nextState: 'ASK_TIME',
    dataUpdate: { date: dateStr },
  }
}
