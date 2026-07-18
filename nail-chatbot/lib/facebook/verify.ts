import crypto from 'crypto'

/**
 * Verifies that an incoming webhook request actually came from Facebook.
 * Facebook signs the raw request body with HMAC-SHA256 using the App Secret.
 *
 * @param rawBody  Raw request body as Buffer/string
 * @param signature  Value of the 'x-hub-signature-256' header
 * @returns true if valid, false if tampered/invalid
 */
export function verifyFacebookSignature(
  rawBody: string | Buffer,
  signature: string | null
): boolean {
  if (!signature) return false

  const appSecret = process.env.FB_APP_SECRET
  if (!appSecret) {
    console.error('[FB Verify] FB_APP_SECRET is not configured')
    return false
  }

  // Facebook sends: "sha256=<hex-digest>"
  const expected = `sha256=${crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex')}`

  // Use timingSafeEqual to prevent timing attacks
  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expected)
    )
  } catch {
    return false
  }
}
