import type { StateContext, HandlerResult } from '../states'
import { formatPrice } from '../states'

/**
 * GREETING state handler.
 * First message that triggers the bot — welcome + service overview.
 */
export function handleGreeting(ctx: StateContext): HandlerResult {
  const serviceList = ctx.salon.services
    .map((s) => `• ${s.name} — ${formatPrice(s.price)}`)
    .join('\n')

  const outsideHoursNotice = ctx.isOutsideWorkingHours
    ? `\n⏰ Hiện tại ngoài giờ làm việc của tiệm (${ctx.salon.working_hours_start.slice(0, 5)}–${ctx.salon.working_hours_end.slice(0, 5)}). Tiệm sẽ xác nhận lịch sớm nhất vào giờ làm việc nhé!\n`
    : ''

  const reply = `Chào chị/anh! 💅 Cảm ơn đã liên hệ với ${ctx.salon.name}!
${outsideHoursNotice}
Tiệm hiện có các dịch vụ sau:
${serviceList}

Chị/anh muốn làm dịch vụ nào ạ?`

  return {
    reply,
    nextState: 'ASK_SERVICE',
  }
}
