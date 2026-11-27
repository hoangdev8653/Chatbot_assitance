import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'NailBot — Lễ tân ảo cho tiệm nail',
  description: 'Hệ thống chatbot tự động thu thập thông tin đặt lịch qua Facebook Messenger cho tiệm nail',
  keywords: ['chatbot', 'tiệm nail', 'đặt lịch', 'lễ tân ảo', 'Facebook Messenger'],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          try {
            const savedTheme = localStorage.getItem('nailbot-theme');
            const theme = savedTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
            document.documentElement.dataset.theme = theme;
          } catch {}
        ` }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
