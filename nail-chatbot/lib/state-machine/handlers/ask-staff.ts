import type { StateContext, HandlerResult } from '../states'

const NO_STAFF_PHRASES = [
  'không', 'khong', 'không có', 'không biết', 'tùy tiệm', 'tuy tiem',
  'để tiệm sắp xếp', 'sắp xếp', 'bất kỳ', 'ai cũng được', 'ok',
  'không cần', 'random', 'tuỳ', 'tuỳ tiệm',
]

/**
 * ASK_STAFF state handler.
 * Optional step — customer can say "no preference" to skip.
 */
export function handleAskStaff(ctx: StateContext): HandlerResult {
  const msg = ctx.message.toLowerCase().trim()

  // Check if customer has no preference
  const hasNoPreference = NO_STAFF_PHRASES.some((p) => msg.includes(p))

  let preferredStaff: string | undefined
  let staffNote = 'Tiệm sẽ sắp xếp thợ phù hợp cho chị/anh ạ.'

  if (!hasNoPreference) {
    // Try to match against known staff names
    const matched = ctx.salon.staff.find((s) =>
      msg.includes(s.toLowerCase()) || s.toLowerCase().includes(msg)
    )

    if (matched) {
      preferredStaff = matched
      staffNote = `Tiệm ghi nhận chị/anh muốn thợ ${matched} ạ.`
    } else {
      // Customer mentioned a name but it doesn't match — record as-is
      preferredStaff = ctx.message.trim()
      staffNote = `Tiệm ghi nhận yêu cầu về thợ rồi ạ.`
    }
  }

  // Determine next state: if customer already has phone on file, skip ASK_CONTACT
  const hasContact = !!(ctx.customer.phone)
  const nextState = hasContact ? 'CONFIRM_SUMMARY' : 'ASK_CONTACT'

  const nextQuestion = hasContact
    ? '\n\nTiệm sẽ tóm tắt lại thông tin đặt lịch cho chị/anh nhé!'
    : '\n\nChị/anh có thể cho tiệm xin tên và số điện thoại để tiện liên hệ xác nhận lịch ạ? 😊'

  return {
    reply: `${staffNote}${nextQuestion}`,
    nextState,
    dataUpdate: preferredStaff ? { staff: preferredStaff } : {},
  }
}
