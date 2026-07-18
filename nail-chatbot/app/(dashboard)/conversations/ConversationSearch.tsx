'use client'

import { useRouter } from 'next/navigation'
import { useState, useEffect, useRef, useTransition } from 'react'

interface Props {
  initialQuery: string
  filter: string
}

export default function ConversationSearch({ initialQuery, filter }: Props) {
  const router = useRouter()
  const [query, setQuery] = useState(initialQuery)
  const [isSearching, setIsSearching] = useState(false)
  const [isPending, startTransition] = useTransition()
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // Synchronize state with searchParams when the page re-renders
  useEffect(() => {
    setQuery(initialQuery)
  }, [initialQuery])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setQuery(val)
    setIsSearching(true)

    // Clear previous timer to start new inactivity window
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }

    // Wait 3 seconds after user stops typing before calling the API
    timerRef.current = setTimeout(() => {
      startTransition(() => {
        const searchParams = new URLSearchParams(window.location.search)
        searchParams.set('filter', filter)
        if (val.trim()) {
          searchParams.set('q', val.trim())
        } else {
          searchParams.delete('q')
        }
        router.push(`/conversations?${searchParams.toString()}`)
        setIsSearching(false)
      })
    }, 3000)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const isLoading = isSearching || isPending

  return (
    <div style={{ marginLeft: 'auto', position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <input
        type="text"
        className="input"
        value={query}
        onChange={handleChange}
        placeholder="Tìm theo tên, SĐT..."
        style={{
          width: '240px',
          paddingRight: isLoading ? '32px' : '12px',
          transition: 'border-color 0.2s ease',
          borderColor: isLoading ? 'var(--brand-500)' : 'var(--glass-border)'
        }}
      />
      {isLoading && (
        <span style={{
          position: 'absolute',
          right: '10px',
          fontSize: '0.85rem',
          animation: 'pulse 1.2s infinite ease-in-out',
          color: 'var(--brand-500)'
        }}>
          ⏳
        </span>
      )}
    </div>
  )
}
