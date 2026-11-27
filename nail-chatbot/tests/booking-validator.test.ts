import { describe, expect, it } from 'vitest'
import { validateBookingDateTime } from '../lib/booking-validator'
import type { Salon } from '../types/database'

const salon: Salon = {
  id: 'salon-1',
  name: 'Test salon',
  fb_page_id: null,
  working_hours_start: '08:00:00',
  working_hours_end: '20:00:00',
  timezone: 'Asia/Ho_Chi_Minh',
  services: [],
  staff: [],
  owner_id: null,
  created_at: '2026-01-01T00:00:00.000Z',
}

describe('validateBookingDateTime', () => {
  it('rejects malformed dates and times', () => {
    expect(validateBookingDateTime(salon, 'invalid', '10:00').valid).toBe(false)
    expect(validateBookingDateTime(salon, '2099-01-01', '25:00').valid).toBe(false)
  })

  it('rejects times outside salon opening hours', () => {
    const result = validateBookingDateTime(salon, '2099-01-01', '20:00')
    expect(result.valid).toBe(false)
    expect(result.reason).toContain('ngoài giờ làm việc')
  })

  it('accepts a future in-hours appointment', () => {
    expect(validateBookingDateTime(salon, '2099-01-01', '10:00')).toEqual({ valid: true })
  })
})
