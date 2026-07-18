import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import { vi } from 'date-fns/locale'
import type { Message, Booking, Customer } from '@/types/database'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

export default async function ConversationDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  const { data: salon } = await supabase
    .from('salons')
    .select('id')
    .eq('owner_id', user!.id)
    .single()

  if (!salon) return notFound()

  // Fetch conversation
  const { data: conv } = await supabase
    .from('conversations')
    .select('*, customers(*)')
    .eq('id', id)
    .eq('salon_id', salon.id)
    .single()

  if (!conv) return notFound()

  // Fetch messages
  const { data: messages } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true })

  // Fetch related booking
  const { data: booking } = await supabase
    .from('bookings')
    .select('*')
    .eq('conversation_id', id)
    .single()

  const customer = conv.customers as Customer
  const isPaused = conv.bot_paused_until && new Date(conv.bot_paused_until) > new Date()

  const stateColors: Record<string, string> = {
    DONE: 'badge-confirmed',
    NEEDS_HUMAN: 'badge-human',
    GREETING: 'badge-paused',
  }

  const senderLabel: Record<string, string> = {
    customer: customer?.name || 'Khách',
    bot: '🤖 Bot',
    staff: '👩 Tiệm',
  }

  return (
    <div className="animate-fade-in-up" style={{ maxWidth: '900px' }}>
      {/* Back button */}
      <Link href="/conversations" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', textDecoration: 'none', fontSize: '0.85rem', marginBottom: '20px' }}>
        ← Quay lại danh sách
      </Link>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* Avatar */}
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '50%',
            backgroundColor: 'var(--brand-100)',
            color: 'var(--brand-700)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 600,
            fontSize: '1.2rem',
            overflow: 'hidden',
            flexShrink: 0,
            border: '2px solid var(--glass-border)'
          }}>
            {customer?.avatar_url ? (
              <img src={customer.avatar_url} alt={customer.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              (customer?.name || 'K')[0].toUpperCase()
            )}
          </div>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '4px' }}>
              Hội thoại với {customer?.name || 'Khách ẩn danh'}
            </h1>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              {customer?.phone && <span>📞 {customer.phone}</span>}
              {customer?.fb_psid && <span style={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>PSID: {customer.fb_psid}</span>}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`badge ${stateColors[conv.state] || 'badge-paused'}`}>
            {conv.state}
          </span>
          {conv.needs_human && <span className="badge badge-human">⚠️ Cần xử lý</span>}
          {isPaused && <span className="badge badge-paused">⏸️ Bot dừng đến {format(new Date(conv.bot_paused_until!), 'HH:mm')}</span>}
          {(conv.needs_human || isPaused) && (
            <form action={`/api/conversations/${conv.id}/resume`} method="POST">
              <button
                type="submit"
                className="btn btn-primary"
                style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                🤖 Bật lại Bot
              </button>
            </form>
          )}
        </div>
      </div>

      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '20px',
        alignItems: 'start'
      }}>
        {/* Chat thread */}
        <div className="glass-card" style={{
          flex: '1 1 500px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          maxHeight: '70vh',
          overflowY: 'auto',
          minWidth: '300px'
        }}>
          {(messages as Message[])?.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '32px 0' }}>
              Không có tin nhắn nào
            </div>
          ) : (
            (messages as Message[]).map((msg) => (
              <div key={msg.id} style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: msg.sender === 'customer' ? 'flex-start' : 'flex-end',
                gap: '4px',
              }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', paddingLeft: '4px', paddingRight: '4px' }}>
                  {senderLabel[msg.sender]} · {format(new Date(msg.created_at), 'HH:mm, dd/MM')}
                </div>
                <div className={`msg-bubble msg-bubble-${msg.sender}`} style={{ whiteSpace: 'pre-wrap' }}>
                  {msg.content}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Booking info sidebar */}
        <div style={{
          flex: '1 1 320px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          minWidth: '300px'
        }}>
          {booking ? (
            <div className="glass-card" style={{ padding: '20px' }}>
              <div className="section-title" style={{ marginBottom: '16px', fontSize: '1rem' }}>
                📋 Thông tin lịch hẹn
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.88rem' }}>
                {[
                  { label: 'Dịch vụ', value: booking.service },
                  { label: 'Ngày', value: format(new Date(booking.requested_date + 'T00:00:00'), 'EEEE, dd/MM/yyyy', { locale: vi }) },
                  { label: 'Giờ', value: booking.requested_time },
                  { label: 'Thợ', value: booking.preferred_staff || 'Tiệm sắp xếp' },
                ].map((item) => (
                  <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{item.label}</span>
                    <span style={{ fontWeight: 500, textAlign: 'right' }}>{item.value}</span>
                  </div>
                ))}
                <div className="divider" />
                <BookingActions bookingId={booking.id} status={booking.status} />
              </div>
            </div>
          ) : (
            <div className="glass-card" style={{ padding: '20px', color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center' }}>
              Chưa có lịch hẹn được tạo
            </div>
          )}

          {/* Collected data */}
          {conv.collected_data && Object.keys(conv.collected_data).length > 0 && (
            <div className="glass-card" style={{ padding: '20px' }}>
              <div className="section-title" style={{ marginBottom: '12px', fontSize: '0.9rem' }}>
                📝 Dữ liệu đã thu thập
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem' }}>
                {Object.entries(conv.collected_data).map(([k, v]) => v ? (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                    <span>{String(v)}</span>
                  </div>
                ) : null)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Server action for booking status update
async function BookingActions({ bookingId, status }: { bookingId: string; status: string }) {
  return (
    <div style={{ display: 'flex', gap: '8px' }}>
      {status === 'pending' && (
        <>
          <form action={`/api/bookings/${bookingId}/confirm`} method="POST" style={{ flex: 1 }}>
            <button type="submit" className="btn btn-success" style={{ width: '100%', padding: '7px' }}>
              ✓ Xác nhận
            </button>
          </form>
          <form action={`/api/bookings/${bookingId}/cancel`} method="POST" style={{ flex: 1 }}>
            <button type="submit" className="btn btn-danger" style={{ width: '100%', padding: '7px' }}>
              ✗ Hủy
            </button>
          </form>
        </>
      )}
      {status === 'confirmed' && (
        <span className="badge badge-confirmed" style={{ width: '100%', justifyContent: 'center' }}>
          ✅ Đã xác nhận
        </span>
      )}
      {status === 'cancelled' && (
        <span className="badge badge-cancelled" style={{ width: '100%', justifyContent: 'center' }}>
          ❌ Đã hủy
        </span>
      )}
    </div>
  )
}
