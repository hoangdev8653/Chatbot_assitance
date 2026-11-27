import { NextRequest } from 'next/server'

/** Reject cross-site form submissions to cookie-authenticated mutations. */
export function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  if (origin) return origin === request.nextUrl.origin

  const referer = request.headers.get('referer')
  if (!referer) return false

  try {
    return new URL(referer).origin === request.nextUrl.origin
  } catch {
    return false
  }
}
