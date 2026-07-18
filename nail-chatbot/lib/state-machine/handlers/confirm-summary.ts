import type { StateContext, HandlerResult } from '../states'
import type { CollectedData } from '@/types/database'
import { format, parseISO } from 'date-fns'
import { vi } from 'date-fns/locale'

/**
 * CONFIRM_SUMMARY state handler.
 * Summarizes all collected booking information and transitions to DONE.
 */
export function handleConfirmSummary(ctx: StateContext): HandlerResult {
  const d: CollectedData = ctx.collectedData
  const customerName = d.name || ctx.customer.name || 'Khách'
  const phone = d.phone || ctx.customer.phone || 'Chưa có'

  // Format date nicely
  let dateDisplay = d.date || 'Chưa rõ'
  if (d.date) {
    try {
      dateDisplay = format(parseISO(d.date), 'EEEE, dd/MM/yyyy', { locale: vi })
    } catch {
      dateDisplay = d.date
    }
  }

  const staffLine = d.staff
    ? `👩‍🎨 Thợ: ${d.staff}`
    : '👩‍🎨 Thợ: Tiệm sắp xếp'

  const summary = `✅ *Xác nhận thông tin đặt lịch*

👤 Tên: ${customerName}
📞 SĐT: ${phone}
💅 Dịch vụ: ${d.service || 'Chưa rõ'}
📅 Ngày: ${dateDisplay}
⏰ Giờ: ${d.time || 'Chưa rõ'}
${staffLine}

Tiệm đã ghi nhận thông tin và sẽ liên hệ xác nhận lịch cho chị/anh sớm nhất có thể ạ! 🙏

Nếu cần điều chỉnh, chị/anh cứ nhắn tin cho tiệm nhé!`

  return {
    reply: summary,
    nextState: 'DONE',
  }
}
