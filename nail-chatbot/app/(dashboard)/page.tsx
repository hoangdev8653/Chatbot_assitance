import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { format, parseISO } from 'date-fns'
import { vi } from 'date-fns/locale'
import type { BookingWithCustomer, ConversationWithCustomer } from '@/types/database'
import DashboardRefresh from '@/components/DashboardRefresh'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const supabase = await createClient()

  // Get current user's salon
  const { data: { user } } = await supabase.auth.getUser()
  const { data: salon } = await supabase
    .from('salons')
    .select('*')
    .eq('owner_id', user!.id)
    .single()

  if (!salon) {
    return (
      <div style={{
        padding: '80px 24px',
        textAlign: 'center',
        background: 'radial-gradient(circle at 50% 30%, rgba(217, 70, 239, 0.08) 0%, transparent 60%)',
        borderRadius: '24px',
        border: '1px solid var(--glass-border)'
      }}>
        <div style={{
          fontSize: '4rem',
          marginBottom: '20px',
        }}>💅</div>
        <h2 style={{ fontSize: '1.6rem', fontWeight: 700, marginBottom: '12px' }}>Chưa cấu hình tiệm</h2>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '420px', margin: '0 auto 24px', fontSize: '0.95rem' }}>
          Vui lòng cập nhật cấu hình thông tin tiệm (giờ hoạt động, dịch vụ, thợ) để hệ thống bắt đầu tự động hóa quy trình.
        </p>
        <Link href="/settings" className="btn btn-primary" style={{ padding: '12px 28px' }}>
          Cấu hình tiệm ngay
        </Link>
      </div>
    )
  }

  // Fetch today's bookings
  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const { data: todayBookings } = await supabase
    .from('bookings')
    .select('*, customers(*)')
    .eq('salon_id', salon.id)
    .eq('requested_date', todayStr)
    .order('requested_time', { ascending: true })

  // Fetch pending bookings (this week)
  const { data: pendingBookings } = await supabase
    .from('bookings')
    .select('*, customers(*)')
    .eq('salon_id', salon.id)
    .eq('status', 'pending')
    .gte('requested_date', todayStr)
    .order('requested_date', { ascending: true })
    .limit(10)

  // Fetch conversations needing human attention
  const { data: humanConvs } = await supabase
    .from('conversations')
    .select('*, customers(*)')
    .eq('salon_id', salon.id)
    .eq('needs_human', true)
    .order('updated_at', { ascending: false })
    .limit(5)

  // Stats
  const totalToday = todayBookings?.length || 0
  const totalPending = pendingBookings?.length || 0
  const totalNeedHuman = humanConvs?.length || 0

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      pending: 'badge-pending',
      confirmed: 'badge-confirmed',
      cancelled: 'badge-cancelled',
    }
    const labels: Record<string, string> = {
      pending: 'Chờ xác nhận',
      confirmed: 'Đã xác nhận',
      cancelled: 'Đã hủy',
    }
    return <span className={`badge ${map[status] || ''}`}>{labels[status] || status}</span>
  }

  return (
    <div className="animate-fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {/* Auto-refresh every 30 seconds so new bookings show up without F5 */}
      <DashboardRefresh intervalSeconds={30} />
      
      {/* Header Banner */}
      <div style={{
        padding: '32px 40px',
        borderRadius: '24px',
        background: 'var(--banner-bg)',
        border: '1px solid var(--glass-border)',
        boxShadow: 'var(--shadow-md)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '20px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Glow decoration */}
        <div style={{
          position: 'absolute', top: '-50px', right: '-50px',
          width: '200px', height: '200px',
          background: 'radial-gradient(circle, rgba(217, 70, 239, 0.15) 0%, transparent 70%)',
          pointerEvents: 'none'
        }} />
        
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1 style={{ fontSize: '2.1rem', fontWeight: 800, marginBottom: '6px', letterSpacing: '-0.02em' }}>
            Xin chào, <span className="gradient-text" style={{ fontWeight: 800 }}>{salon.name}</span> 👋
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ display: 'inline-block', width: '6px', height: '6px', background: 'var(--accent-cyan)', borderRadius: '50%' }}></span>
            Cửa hàng của bạn đang hoạt động ổn định trên hệ thống virtual assistant.
          </p>
        </div>
        <div style={{
          textAlign: 'right',
          background: 'var(--surface-1)',
          padding: '12px 20px',
          borderRadius: '16px',
          border: '1px solid var(--glass-border)',
          backdropFilter: 'blur(8px)'
        }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>Thời gian hệ thống</div>
          <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
            {format(new Date(), 'EEEE, dd/MM/yyyy', { locale: vi })}
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '20px',
      }}>
        {/* Stat 1 */}
        <div className="stat-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="stat-number" style={{ fontSize: '2.8rem', fontWeight: 800 }}>{totalToday}</div>
              <div className="stat-label" style={{ marginTop: '4px', fontSize: '0.82rem' }}>Lịch hẹn hôm nay</div>
            </div>
            <div style={{
              width: '48px', height: '48px',
              borderRadius: '14px',
              background: 'rgba(34, 211, 238, 0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--accent-cyan)'
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
            </div>
          </div>
        </div>

        {/* Stat 2 */}
        <div className="stat-card" style={{
          padding: '24px',
          borderTop: '3px solid var(--status-pending)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="stat-number" style={{ fontSize: '2.8rem', fontWeight: 800, color: 'var(--status-pending)' }}>{totalPending}</div>
              <div className="stat-label" style={{ marginTop: '4px', fontSize: '0.82rem' }}>Lịch hẹn chờ xác nhận</div>
            </div>
            <div style={{
              width: '48px', height: '48px',
              borderRadius: '14px',
              background: 'rgba(245, 158, 11, 0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--status-pending)'
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            </div>
          </div>
        </div>

        {/* Stat 3 */}
        <div className="stat-card" style={{
          padding: '24px',
          borderTop: '3px solid var(--status-human)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="stat-number" style={{
                fontSize: '2.8rem',
                fontWeight: 800,
                color: 'var(--status-human)'
              }}>{totalNeedHuman}</div>
              <div className="stat-label" style={{ marginTop: '4px', fontSize: '0.82rem' }}>Cần xử lý thủ công</div>
            </div>
            <div style={{
              width: '48px', height: '48px',
              borderRadius: '14px',
              background: 'rgba(249, 115, 22, 0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--status-human)'
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '32px',
        alignItems: 'start'
      }}>
        
        {/* Today's Bookings Panel */}
        <section style={{
          flex: '1 1 500px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          minWidth: '300px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="section-title">
              <span style={{ fontSize: '1.25rem' }}>📅</span> Lịch hẹn hôm nay
              <span style={{
                fontSize: '0.78rem',
                fontWeight: 500,
                color: 'var(--text-muted)',
                background: 'rgba(255, 255, 255, 0.03)',
                padding: '2px 8px',
                borderRadius: '6px',
                border: '1px solid var(--glass-border)',
                marginLeft: '8px'
              }}>
                {totalToday} lượt đặt
              </span>
            </h2>
          </div>

          <div className="glass-card" style={{ overflow: 'hidden', padding: '6px' }}>
            {totalToday === 0 ? (
              <div style={{ padding: '64px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>🎉</div>
                <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: '4px' }}>Hôm nay thảnh thơi!</div>
                <div style={{ fontSize: '0.85rem' }}>Không có lịch hẹn nào được ghi nhận cho hôm nay.</div>
              </div>
            ) : (
              <table className="data-table" style={{ borderCollapse: 'separate', borderSpacing: '0 4px' }}>
                <thead>
                  <tr style={{ background: 'rgba(255, 255, 255, 0.01)' }}>
                    <th style={{ borderRadius: '8px 0 0 8px' }}>Giờ</th>
                    <th>Khách hàng</th>
                    <th>Dịch vụ</th>
                    <th>Người làm</th>
                    <th style={{ borderRadius: '0 8px 8px 0', textAlign: 'right' }}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {(todayBookings as BookingWithCustomer[]).map((booking) => (
                    <tr key={booking.id}>
                      <td style={{ fontWeight: 700, color: 'var(--accent-cyan)', fontSize: '0.95rem' }}>
                        {booking.requested_time}
                      </td>
                      <td style={{ verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            backgroundColor: 'var(--brand-100)',
                            color: 'var(--brand-700)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 600,
                            fontSize: '0.8rem',
                            overflow: 'hidden',
                            flexShrink: 0,
                            border: '1px solid var(--glass-border)'
                          }}>
                            {booking.customers?.avatar_url ? (
                              <img src={booking.customers.avatar_url} alt={booking.customers.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              (booking.customers?.name || 'K')[0].toUpperCase()
                            )}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                              {booking.customers?.name || 'Khách ẩn danh'}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                              {booking.customers?.phone || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span style={{
                          background: 'rgba(217, 70, 239, 0.08)',
                          color: 'var(--brand-300)',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          border: '1px solid rgba(217, 70, 239, 0.15)',
                          fontSize: '0.85rem',
                          fontWeight: 500
                        }}>{booking.service}</span>
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                        {booking.preferred_staff || 'Tiệm tự sắp xếp'}
                      </td>
                      <td style={{ textAlign: 'right' }}>{statusBadge(booking.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Needs Human Action Panel */}
        <section style={{
          flex: '1 1 380px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          minWidth: '300px'
        }}>
          <h2 className="section-title">
            <span style={{ fontSize: '1.25rem' }}>💬</span> Tin nhắn cần phản hồi
            {totalNeedHuman > 0 && (
              <span className="badge badge-human animate-pulse-glow" style={{ marginLeft: '8px' }}>
                {totalNeedHuman} cuộc
              </span>
            )}
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {(humanConvs as ConversationWithCustomer[])?.length === 0 ? (
              <div className="glass-card" style={{
                padding: '36px 20px',
                textAlign: 'center',
                color: 'var(--text-muted)'
              }}>
                <div style={{ fontSize: '2rem', marginBottom: '8px' }}>✅</div>
                <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.88rem' }}>Mọi thứ trong tầm kiểm soát</div>
                <div style={{ fontSize: '0.78rem', marginTop: '2px' }}>Không có cuộc hội thoại nào cần xử lý thủ công.</div>
              </div>
            ) : (
              (humanConvs as ConversationWithCustomer[]).map((conv) => (
                <Link
                  key={conv.id}
                  href={`/conversations/${conv.id}`}
                  className="glass-card"
                  style={{
                    padding: '16px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    textDecoration: 'none',
                    background: 'rgba(249, 115, 22, 0.03)',
                    borderLeft: '4px solid var(--status-human)'
                  }}
                  id={`needs-human-${conv.id}`}
                >
                  {/* Avatar */}
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--brand-100)',
                    color: 'var(--brand-700)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    overflow: 'hidden',
                    flexShrink: 0,
                    border: '1px solid var(--glass-border)'
                  }}>
                    {conv.customers?.avatar_url ? (
                      <img src={conv.customers.avatar_url} alt={conv.customers.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      (conv.customers?.name || 'K')[0].toUpperCase()
                    )}
                  </div>
                  
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                        {conv.customers?.name || 'Khách ẩn danh'}
                      </span>
                      <span style={{
                        fontSize: '0.72rem',
                        color: 'var(--status-human)',
                        fontWeight: 600,
                        background: 'rgba(249, 115, 22, 0.1)',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        border: '1px solid rgba(249, 115, 22, 0.2)'
                      }}>Cần hỗ trợ</span>
                    </div>
                    <div style={{
                      fontSize: '0.8rem',
                      color: 'var(--text-secondary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px'
                    }}>
                      <div>📞 {conv.customers?.phone || 'Chưa cung cấp SĐT'}</div>
                      <div style={{
                        fontSize: '0.74rem',
                        color: 'var(--text-muted)',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        marginTop: '4px'
                      }}>
                        Khách hỏi ngoài kịch bản - Click để xem chat
                      </div>
                    </div>
                  </div>
                </Link>
              ))
            )}

            <Link href="/conversations?filter=needs_human" className="btn btn-ghost" style={{
              textAlign: 'center',
              padding: '12px',
              fontSize: '0.85rem',
              fontWeight: 600,
              borderRadius: '12px',
              marginTop: '4px'
            }}>
              Xem tất cả hội thoại →
            </Link>
          </div>
        </section>
      </div>

      {/* Upcoming Pending Bookings Table */}
      {pendingBookings && pendingBookings.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
          <h2 className="section-title">
            <span style={{ fontSize: '1.25rem' }}>⏳</span> Lịch hẹn chờ xác nhận mới nhất
          </h2>
          <div className="glass-card" style={{ overflow: 'hidden', padding: '6px', background: 'rgba(26, 17, 40, 0.25)' }}>
            <table className="data-table">
              <thead>
                <tr style={{ background: 'rgba(255, 255, 255, 0.01)' }}>
                  <th style={{ borderRadius: '8px 0 0 8px' }}>Ngày đặt</th>
                  <th>Giờ đặt</th>
                  <th>Khách hàng</th>
                  <th>Dịch vụ yêu cầu</th>
                  <th style={{ borderRadius: '0 8px 8px 0', textAlign: 'right' }}>Hành động</th>
                </tr>
              </thead>
              <tbody>
                {(pendingBookings as BookingWithCustomer[]).map((booking) => (
                  <tr key={booking.id}>
                    <td style={{ fontWeight: 600 }}>{format(parseISO(booking.requested_date), 'dd/MM/yyyy')}</td>
                    <td style={{ fontWeight: 700, color: 'var(--brand-300)' }}>{booking.requested_time}</td>
                    <td style={{ verticalAlign: 'middle' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          backgroundColor: 'var(--brand-100)',
                          color: 'var(--brand-700)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 600,
                          fontSize: '0.8rem',
                          overflow: 'hidden',
                          flexShrink: 0,
                          border: '1px solid var(--glass-border)'
                        }}>
                          {booking.customers?.avatar_url ? (
                            <img src={booking.customers.avatar_url} alt={booking.customers.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            (booking.customers?.name || 'K')[0].toUpperCase()
                          )}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{booking.customers?.name || 'Khách ẩn danh'}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{booking.customers?.phone || '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span style={{
                        background: 'rgba(255, 255, 255, 0.04)',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--glass-border)',
                        fontSize: '0.85rem'
                      }}>{booking.service}</span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Link
                        href={`/conversations/${booking.conversation_id}`}
                        className="btn btn-primary"
                        style={{ padding: '6px 14px', fontSize: '0.8rem', borderRadius: '8px' }}
                      >
                        Xử lý ngay
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
