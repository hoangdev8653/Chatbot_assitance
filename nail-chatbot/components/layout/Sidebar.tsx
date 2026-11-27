'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { BarChart3, CalendarDays, LogOut, Menu, MessageCircle, Moon, Settings, Sun, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

const navItems = [
  { href: '/', icon: BarChart3, label: 'Tổng quan' },
  { href: '/conversations', icon: MessageCircle, label: 'Hội thoại' },
  { href: '/bookings', icon: CalendarDays, label: 'Lịch hẹn' },
  { href: '/settings', icon: Settings, label: 'Cấu hình tiệm' },
]

function ThemeToggle() {
  useEffect(() => {
    const saved = localStorage.getItem('nailbot-theme')
    const nextTheme = saved || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    document.documentElement.dataset.theme = nextTheme
  }, [])

  function toggleTheme() {
    const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = nextTheme
    localStorage.setItem('nailbot-theme', nextTheme)
  }

  return (
    <button className="theme-toggle" onClick={toggleTheme} type="button" aria-label="Đổi giao diện sáng tối">
      <Sun className="theme-icon-light" size={17} aria-hidden />
      <Moon className="theme-icon-dark" size={17} aria-hidden />
      <span>Đổi giao diện</span>
    </button>
  )
}

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <>
      <button className="mobile-menu-trigger" onClick={() => setOpen(true)} type="button" aria-label="Mở menu">
        <Menu size={22} />
      </button>
      {open && <button className="sidebar-backdrop" onClick={() => setOpen(false)} aria-label="Đóng menu" />}
      <aside className={`app-sidebar${open ? ' is-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">💅</div>
          <div>
            <div className="brand-name">NailBot</div>
            <div className="brand-subtitle">Lễ tân ảo</div>
          </div>
          <button className="mobile-close" onClick={() => setOpen(false)} type="button" aria-label="Đóng menu"><X size={20} /></button>
        </div>

        <nav className="sidebar-nav" aria-label="Điều hướng chính">
          {navItems.map(({ href, icon: Icon, label }) => {
            const isActive = href === '/' ? pathname === '/' : pathname.startsWith(href)
            return (
              <Link key={href} href={href} className={`nav-item${isActive ? ' active' : ''}`} onClick={() => setOpen(false)}>
                <Icon size={18} strokeWidth={2} aria-hidden />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <ThemeToggle />
          <button onClick={handleLogout} className="nav-item logout-button" type="button" id="logout-btn">
            <LogOut size={18} aria-hidden />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>
    </>
  )
}
