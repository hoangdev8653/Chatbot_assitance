/** Business-rule validation for booking date and time. */
import type { Salon } from '@/types/database'

export interface ValidationResult {
  valid: boolean
  reason?: string
}

function toMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value)
  if (!match) return null

  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : null
}

function salonLocalDateTime(timezone: string, now = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .filter(({ type }) => type !== 'literal')
      .map(({ type, value }) => [type, value])
  )

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

/**
 * Checks a booking against the salon's local time and configured opening hours.
 * Date-only values are compared as wall-clock strings to avoid accidentally
 * using the deployment server's timezone.
 */
export function validateBookingDateTime(
  salon: Salon,
  date: string,
  time: string
): ValidationResult {
  const requestedMinutes = toMinutes(time)
  const openingMinutes = toMinutes(salon.working_hours_start)
  const closingMinutes = toMinutes(salon.working_hours_end)

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || requestedMinutes === null) {
    return { valid: false, reason: 'Ngày hoặc giờ không hợp lệ.' }
  }

  if (openingMinutes === null || closingMinutes === null || openingMinutes >= closingMinutes) {
    console.error('[Booking] Invalid salon working hours', salon.id)
    return { valid: false, reason: 'Tiệm chưa cấu hình giờ làm việc hợp lệ.' }
  }

  if (`${date}T${time}` < salonLocalDateTime(salon.timezone)) {
    return {
      valid: false,
      reason: `Ngày hẹn ${date} đã qua rồi ạ. Chị/anh vui lòng chọn thời gian sắp tới nhé!`,
    }
  }

  if (requestedMinutes < openingMinutes || requestedMinutes >= closingMinutes) {
    const formatTime = (minutes: number) =>
      `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

    return {
      valid: false,
      reason: `Giờ ${time} nằm ngoài giờ làm việc của tiệm (${formatTime(openingMinutes)} – ${formatTime(closingMinutes)}). Chị/anh chọn giờ khác trong khung này nhé!`,
    }
  }

  return { valid: true }
}
