'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Salon, Service } from '@/types/database'

export default function SettingsPage() {
  const [salon, setSalon] = useState<Salon | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Form state
  const [name, setName] = useState('')
  const [fbPageId, setFbPageId] = useState('')
  const [hoursStart, setHoursStart] = useState('08:00')
  const [hoursEnd, setHoursEnd] = useState('20:00')
  const [timezone, setTimezone] = useState('Asia/Ho_Chi_Minh')
  const [services, setServices] = useState<Service[]>([])
  const [staff, setStaff] = useState<string[]>([])
  const [newServiceName, setNewServiceName] = useState('')
  const [newServicePrice, setNewServicePrice] = useState('')
  const [newStaffName, setNewStaffName] = useState('')
  const [knowledgeBase, setKnowledgeBase] = useState('')

  useEffect(() => {
    async function loadSalon() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data } = await supabase
        .from('salons')
        .select('*')
        .eq('owner_id', user.id)
        .single()

      if (data) {
        setSalon(data as Salon)
        setName(data.name)
        setFbPageId(data.fb_page_id || '')
        setHoursStart(data.working_hours_start.slice(0, 5))
        setHoursEnd(data.working_hours_end.slice(0, 5))
        setTimezone(data.timezone)
        setServices(data.services || [])
        setStaff(data.staff || [])
        setKnowledgeBase(data.knowledge_base || '')
      }
      setLoading(false)
    }
    loadSalon()
  }, [])

  async function handleSave() {
    setSaving(true)
    setError(null)

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const payload = {
      name,
      fb_page_id: fbPageId || null,
      working_hours_start: hoursStart + ':00',
      working_hours_end: hoursEnd + ':00',
      timezone,
      services,
      staff,
      knowledge_base: knowledgeBase || null,
    }

    if (salon) {
      const { error: e } = await supabase
        .from('salons')
        .update(payload)
        .eq('id', salon.id)
      if (e) { setError(e.message); setSaving(false); return }
    } else {
      const { error: e } = await supabase
        .from('salons')
        .insert({ ...payload, owner_id: user.id })
      if (e) { setError(e.message); setSaving(false); return }
    }

    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  function addService() {
    if (!newServiceName.trim()) return
    const price = parseInt(newServicePrice) || 0
    setServices([...services, { name: newServiceName.trim(), price }])
    setNewServiceName('')
    setNewServicePrice('')
  }

  function removeService(idx: number) {
    setServices(services.filter((_, i) => i !== idx))
  }

  function addStaff() {
    if (!newStaffName.trim()) return
    setStaff([...staff, newStaffName.trim()])
    setNewStaffName('')
  }

  function removeStaff(idx: number) {
    setStaff(staff.filter((_, i) => i !== idx))
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {[1, 2, 3].map((i) => (
          <div key={i} className="skeleton" style={{ height: '80px', borderRadius: '16px' }} />
        ))}
      </div>
    )
  }

  return (
    <div className="animate-fade-in-up" style={{ maxWidth: '1200px', width: '100%' }}>
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '4px' }}>
          ⚙️ Cấu hình tiệm
        </h1>
        <p style={{ color: 'var(--text-muted)' }}>
          Chỉnh sửa thông tin tiệm, dịch vụ, và thợ
        </p>
      </div>

      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '32px',
        alignItems: 'start'
      }}>
        {/* Left Column: Salon configurations */}
        <div style={{
          flex: '1 1 550px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
          minWidth: '320px'
        }}>
          {/* Basic info */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <div className="section-title" style={{ marginBottom: '20px' }}>📍 Thông tin cơ bản</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label className="label" htmlFor="salon-name">Tên tiệm</label>
                <input id="salon-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tiệm nail Lan" />
              </div>
              <div>
                <label className="label" htmlFor="fb-page-id">Facebook Page ID</label>
                <input id="fb-page-id" className="input" value={fbPageId} onChange={(e) => setFbPageId(e.target.value)} placeholder="123456789012345" />
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Tìm trong Meta for Developers → App → Messenger Settings
                </p>
              </div>
            </div>
          </div>

          {/* Working hours */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <div className="section-title" style={{ marginBottom: '20px' }}>🕐 Giờ làm việc</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div>
                <label className="label" htmlFor="hours-start">Giờ mở cửa</label>
                <input id="hours-start" type="time" className="input" value={hoursStart} onChange={(e) => setHoursStart(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="hours-end">Giờ đóng cửa</label>
                <input id="hours-end" type="time" className="input" value={hoursEnd} onChange={(e) => setHoursEnd(e.target.value)} />
              </div>
            </div>
            <div style={{ marginTop: '14px' }}>
              <label className="label" htmlFor="timezone">Múi giờ</label>
              <select id="timezone" className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh (GMT+7)</option>
                <option value="Asia/Bangkok">Asia/Bangkok (GMT+7)</option>
                <option value="Asia/Singapore">Asia/Singapore (GMT+8)</option>
              </select>
            </div>
          </div>

          {/* Services */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <div className="section-title" style={{ marginBottom: '16px' }}>💅 Dịch vụ</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
              {services.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Chưa có dịch vụ nào. Thêm dịch vụ bên dưới.</p>
              ) : (
                services.map((s, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'var(--surface-2)', borderRadius: '10px' }}>
                    <span style={{ flex: 1, fontWeight: 500 }}>{s.name}</span>
                    <span style={{ color: 'var(--brand-600)', fontWeight: 600, minWidth: '80px', textAlign: 'right' }}>
                      {s.price.toLocaleString('vi-VN')}đ
                    </span>
                    <button
                      onClick={() => removeService(i)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--status-cancelled)', fontSize: '1rem', padding: '2px 4px' }}
                      aria-label="Xóa dịch vụ"
                      id={`remove-service-${i}`}
                    >
                      ×
                    </button>
                  </div>
                ))
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px auto', gap: '10px', alignItems: 'end' }}>
              <div>
                <label className="label" htmlFor="new-service-name">Tên dịch vụ</label>
                <input
                  id="new-service-name"
                  className="input"
                  value={newServiceName}
                  onChange={(e) => setNewServiceName(e.target.value)}
                  placeholder="Sơn gel"
                  onKeyDown={(e) => e.key === 'Enter' && addService()}
                />
              </div>
              <div>
                <label className="label" htmlFor="new-service-price">Giá (VNĐ)</label>
                <input
                  id="new-service-price"
                  type="number"
                  className="input"
                  value={newServicePrice}
                  onChange={(e) => setNewServicePrice(e.target.value)}
                  placeholder="150000"
                  onKeyDown={(e) => e.key === 'Enter' && addService()}
                />
              </div>
              <button onClick={addService} className="btn btn-primary" id="add-service-btn" style={{ alignSelf: 'end' }}>
                + Thêm
              </button>
            </div>
          </div>

          {/* Staff */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <div className="section-title" style={{ marginBottom: '16px' }}>👩 Danh sách thợ</div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
              {staff.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Chưa có thợ nào.</p>
              ) : (
                staff.map((s, i) => (
                  <span key={i} className="tag-item">
                    {s}
                    <button
                      onClick={() => removeStaff(i)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--brand-400)', fontSize: '1rem', lineHeight: 1, padding: 0 }}
                      aria-label={`Xóa thợ ${s}`}
                      id={`remove-staff-${i}`}
                    >
                      ×
                    </button>
                  </span>
                ))
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                id="new-staff-name"
                className="input"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Tên thợ"
                onKeyDown={(e) => e.key === 'Enter' && addStaff()}
              />
              <button onClick={addStaff} className="btn btn-primary" id="add-staff-btn">
                + Thêm
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Knowledge Base & Save actions */}
        <div style={{
          flex: '1 1 450px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
          minWidth: '320px',
          position: 'sticky',
          top: '24px'
        }}>
          {/* Knowledge Base */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <div className="section-title" style={{ marginBottom: '12px' }}>📖 Tài liệu thông tin tiệm (Knowledge Base)</div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '16px', lineHeight: '1.4' }}>
              Nhập các thông tin giới thiệu, địa chỉ cụ thể, quy định đặt lịch, FAQ hoặc copy-paste nội dung file tài liệu của tiệm vào đây. AI sẽ tự động đọc hiểu để trả lời khách hàng.
            </p>
            <textarea
              id="knowledge-base"
              className="input"
              style={{ minHeight: '300px', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.5' }}
              value={knowledgeBase}
              onChange={(e) => setKnowledgeBase(e.target.value)}
              placeholder="Ví dụ:&#10;- Địa chỉ tiệm: 123 Nguyễn Trãi, Phường Bến Thành, Quận 1, TP.HCM.&#10;- Tiệm nghỉ thứ hai hàng tuần.&#10;- Tiệm không nhận vẽ móng quá phức tạp, vui lòng inbox trực tiếp nếu cần xem mẫu trước.&#10;- Quy định: Vui lòng đến đúng giờ hẹn, trễ quá 15 phút lịch hẹn sẽ bị tự động hủy."
            />
          </div>

          {/* Error & Save */}
          {error && (
            <div style={{
              padding: '12px 16px',
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.25)',
              borderRadius: '10px',
              color: '#fca5a5',
              fontSize: '0.85rem',
            }}>
              ⚠️ {error}
            </div>
          )}

          <button
            onClick={handleSave}
            className="btn btn-primary"
            id="save-settings-btn"
            disabled={saving}
            style={{ width: '100%', padding: '13px', fontSize: '1rem' }}
          >
            {saving ? 'Đang lưu...' : saved ? '✅ Đã lưu!' : 'Lưu cấu hình'}
          </button>
        </div>
      </div>
    </div>
  )
}
