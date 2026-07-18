import type { StateContext, HandlerResult } from '../states'

/**
 * ASK_SERVICE state handler.
 * Validates that the customer's message names a known service (fuzzy match).
 */
export function handleAskService(ctx: StateContext): HandlerResult | null {
  const msg = ctx.message.toLowerCase().trim()

  // Try to match against configured services (case-insensitive, partial match)
  const matched = ctx.salon.services.find((s) =>
    msg.includes(s.name.toLowerCase()) ||
    s.name.toLowerCase().includes(msg)
  )

  if (!matched) {
    // Not clearly a service — return null to signal out-of-scope check
    return null
  }

  return {
    reply: `Dạ, chị/anh muốn làm ${matched.name} ạ. Tiệm ghi nhận rồi! 😊\n\nChị/anh muốn đến vào ngày nào ạ? (Ví dụ: thứ 6 tuần này, hoặc 20/7)`,
    nextState: 'ASK_DATE',
    dataUpdate: { service: matched.name },
  }
}
