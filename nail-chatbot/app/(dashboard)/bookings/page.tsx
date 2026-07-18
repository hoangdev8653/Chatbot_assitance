import { createClient } from '@/lib/supabase/server'
import { format, parseISO } from 'date-fns'
import { vi } from 'date-fns/locale'
import Link from 'next/link'
import type { BookingWithCustomer } from '@/types/database'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ status?: string; from?: string; to?: string }>
}

export default async function BookingsPage({ searchParams }: Props) {
  const params = await searchParams
  const statusFilter = params.status || 'all'

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: salon } = await supabase
    .from('salons')
    .select('id')
    .eq('owner_id', user!.id)
    .single()

  if (!salon) return <div style={{ color: 'var(--text-muted)' }}>Chưa cấu hình tiệm.</div>

  let q = supabase
    .from('bookings')
    .select('*, customers(*)')
    .eq('salon_id', salon.id)
    .order('requested_date', { ascending: false })
    .order('requested_time', { ascending: true })
    .limit(100)

  if (statusFilter !== 'all') {
    q = q.eq('status', statusFilter)
  }

  const { data: bookings } = await q
  const list = (bookings as BookingWithCustomer[]) || []

  const statusBadge = (status: string) => {
    const map: Record<string, { cls: string; label: string }> = {
      pending:   { cls: 'badge-pending',   label: 'Chờ xác nhận' },
      confirmed: { cls: 'badge-confirmed', label: 'Đã xác nhận'  },
      cancelled: { cls: 'badge-cancelled', label: 'Đã hủy'       },
    }
    const { cls, label } = map[status] || { cls: '', label: status }
    return <span className={`badge ${cls}`}>{label}</span>
  }

  return (
    <div className="animate-fade-in-up">
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '4px' }}>
          📅 Tất cả lịch hẹn
        </h1>
        <p style={{ color: 'var(--text-muted)' }}>Quản lý và xác nhận các lịch hẹn</p>
      </div>

      {/* Status filter */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        {[
          { key: 'all',       label: 'Tất cả'        },
          { key: 'pending',   label: '⏳ Chờ xác nhận' },
          { key: 'confirmed', label: '✅ Đã xác nhận'  },
          { key: 'cancelled', label: '❌ Đã hủy'       },
        ].map((f) => (
          <Link
            key={f.key}
            href={`/bookings?status=${f.key}`}
            className={`btn ${statusFilter === f.key ? 'btn-primary' : 'btn-ghost'}`}
            style={{ padding: '7px 16px', fontSize: '0.85rem' }}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <div className="glass-card" style={{ overflow: 'hidden' }}>
        {list.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Không có lịch hẹn nào
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Giờ</th>
                <th>Khách</th>
                <th>Dịch vụ</th>
                <th>Thợ</th>
                <th>Trạng thái</th>
                <th>Hội thoại</th>
              </tr>
            </thead>
            <tbody>
              {list.map((booking) => (
                <tr key={booking.id} id={`booking-${booking.id}`}>
                  <td style={{ fontWeight: 500 }}>
                    {format(parseISO(booking.requested_date), 'dd/MM/yyyy')}
                  </td>
                  <td style={{ fontWeight: 600, color: 'var(--brand-300)' }}>
                    {booking.requested_time}
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{booking.customers?.name || 'Khách'}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {booking.customers?.phone || '—'}
                    </div>
                  </td>
                  <td>{booking.service}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>
                    {booking.preferred_staff || '—'}
                  </td>
                  <td>{statusBadge(booking.status)}</td>
                  <td>
                    <Link
                      href={`/conversations/${booking.conversation_id}`}
                      className="btn btn-ghost"
                      style={{ padding: '5px 12px', fontSize: '0.8rem' }}
                      id={`view-conv-${booking.id}`}
                    >
                      Xem
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
