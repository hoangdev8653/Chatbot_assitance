'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

/**
 * DashboardRefresh — auto-refreshes the page every N seconds so the owner
 * sees new bookings and conversations without manually pressing F5.
 *
 * Uses router.refresh() (Next.js App Router) which re-fetches server component
 * data without a full page reload — no flash, no scroll reset.
 */
export default function DashboardRefresh({ intervalSeconds = 30 }: { intervalSeconds?: number }) {
  const router = useRouter()
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      router.refresh()
    }, intervalSeconds * 1000)

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [router, intervalSeconds])

  return null // No visible UI — purely a background refresh mechanism
}
