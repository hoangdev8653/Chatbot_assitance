import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { format } from 'date-fns'
import type { ConversationWithCustomer } from '@/types/database'
import ConversationSearch from './ConversationSearch'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ filter?: string; q?: string }>
}

export default async function ConversationsPage({ searchParams }: Props) {
  const params = await searchParams
  const filter = params.filter || 'all'
  const query = params.q || ''

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: salon } = await supabase
    .from('salons')
    .select('id')
    .eq('owner_id', user!.id)
    .single()

  if (!salon) {
    return <div style={{ color: 'var(--text-muted)' }}>Chưa cấu hình tiệm.</div>
  }

  let convQuery = supabase
    .from('conversations')
    .select(query ? '*, customers!inner(*)' : '*, customers(*)')
    .eq('salon_id', salon.id)
    .order('updated_at', { ascending: false })
    .limit(100)

  if (filter === 'needs_human') {
    convQuery = convQuery.eq('needs_human', true)
  } else if (filter === 'paused') {
    convQuery = convQuery.gt('bot_paused_until', new Date().toISOString())
  }

  if (query) {
    convQuery = convQuery.or(`name.ilike.%${query}%,phone.ilike.%${query}%`, { foreignTable: 'customers' })
  }

  const { data: conversations } = await convQuery
  const filtered = (conversations as ConversationWithCustomer[]) || []

  const stateLabel: Record<string, string> = {
    GREETING: 'Chào hỏi',
    ASK_SERVICE: 'Hỏi dịch vụ',
    ASK_DATE: 'Hỏi ngày',
    ASK_TIME: 'Hỏi giờ',
    ASK_STAFF: 'Hỏi thợ',
    ASK_CONTACT: 'Hỏi liên hệ',
    CONFIRM_SUMMARY: 'Xác nhận',
    DONE: 'Hoàn thành',
    NEEDS_HUMAN: 'Cần xử lý',
  }

  return (
    <div className="animate-fade-in-up">
      {/* Header */}
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '4px' }}>
          💬 Hội thoại
        </h1>
        <p style={{ color: 'var(--text-muted)' }}>Quản lý tất cả cuộc hội thoại với khách hàng</p>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {[
          { key: 'all', label: 'Tất cả' },
          { key: 'needs_human', label: '🔴 Cần xử lý' },
          { key: 'paused', label: '⏸️ Bot đang dừng' },
        ].map((f) => (
          <Link
            key={f.key}
            href={`/conversations?filter=${f.key}${query ? `&q=${query}` : ''}`}
            className={`btn ${filter === f.key ? 'btn-primary' : 'btn-ghost'}`}
            style={{ padding: '7px 16px', fontSize: '0.85rem' }}
          >
            {f.label}
          </Link>
        ))}

        <ConversationSearch key={`${filter}:${query}`} initialQuery={query} filter={filter} />
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="glass-card" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Không tìm thấy hội thoại nào
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {filtered.map((conv) => {
            const isPaused = conv.bot_paused_until && new Date(conv.bot_paused_until) > new Date()
            return (
              <Link
                key={conv.id}
                href={`/conversations/${conv.id}`}
                className="glass-card"
                style={{ padding: '16px 20px', display: 'block', textDecoration: 'none' }}
                id={`conv-${conv.id}`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1 }}>
                    {/* Avatar */}
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--brand-100)',
                      color: 'var(--brand-700)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 600,
                      fontSize: '0.9rem',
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                          {conv.customers?.name || 'Khách ẩn danh'}
                        </span>
                        {conv.needs_human && (
                          <span className="badge badge-human">Cần xử lý</span>
                        )}
                        {isPaused && !conv.needs_human && (
                          <span className="badge badge-paused">Bot dừng</span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: '16px' }}>
                        <span>📞 {conv.customers?.phone || '—'}</span>
                        <span>🏷️ {stateLabel[conv.state] || conv.state}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: '16px' }}>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {format(new Date(conv.updated_at), 'dd/MM HH:mm')}
                    </div>
                    {isPaused && (
                      <div style={{ fontSize: '0.72rem', color: '#818cf8', marginTop: '2px' }}>
                        ⏸️ đến {format(new Date(conv.bot_paused_until!), 'HH:mm')}
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
