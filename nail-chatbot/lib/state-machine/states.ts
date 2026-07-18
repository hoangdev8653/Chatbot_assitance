import type { ConversationState, CollectedData } from '@/types/database'

export { ConversationState }

/**
 * Context passed to every state handler.
 */
export interface StateContext {
  /** Raw text message from the customer */
  message: string
  /** Current conversation state */
  state: ConversationState
  /** Data collected so far in this conversation */
  collectedData: CollectedData
  /** Salon configuration */
  salon: {
    id: string
    name: string
    services: Array<{ name: string; price: number }>
    staff: string[]
    working_hours_start: string
    working_hours_end: string
    timezone: string
  }
  /** Customer info */
  customer: {
    id: string
    name: string | null
    phone: string | null
  }
  /** Whether it's currently outside working hours */
  isOutsideWorkingHours: boolean
}

/**
 * Return value from a state handler.
 */
export interface HandlerResult {
  /** Bot reply to send to customer */
  reply: string
  /** New state to transition to */
  nextState: ConversationState
  /** Updated collected data (merge with existing) */
  dataUpdate?: Partial<CollectedData>
}

/**
 * Polite redirection message when bot can't handle a question.
 */
export const OUT_OF_SCOPE_REPLY =
  'Dạ để tiệm tư vấn kỹ hơn cho chị/anh ạ, chị/anh chờ tiệm phản hồi sớm nhé! 🙏'

/**
 * Check if current time is within salon working hours (timezone-aware).
 */
export function checkWorkingHours(
  workingHoursStart: string,
  workingHoursEnd: string,
  timezone: string
): boolean {
  const now = new Date()
  const localTimeStr = now.toLocaleTimeString('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })

  const [currentH, currentM] = localTimeStr.split(':').map(Number)
  const [startH, startM] = workingHoursStart.split(':').map(Number)
  const [endH, endM] = workingHoursEnd.split(':').map(Number)

  const currentMinutes = currentH * 60 + currentM
  const startMinutes = startH * 60 + startM
  const endMinutes = endH * 60 + endM

  return currentMinutes >= startMinutes && currentMinutes < endMinutes
}

/**
 * Format price in VND
 */
export function formatPrice(price: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(price)
}
