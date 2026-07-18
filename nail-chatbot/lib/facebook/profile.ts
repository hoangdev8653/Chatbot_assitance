const FB_GRAPH_URL = 'https://graph.facebook.com/v19.0'

/**
 * Fetches user profile details (first_name, last_name, profile_pic) from the Facebook Graph API.
 * 
 * @param psid Page-Scoped ID of the user
 */
export async function getFacebookUserProfile(psid: string): Promise<{ name: string; avatar_url: string | null } | null> {
  const pageToken = process.env.FB_PAGE_ACCESS_TOKEN
  if (!pageToken) {
    console.error('[FB Profile] FB_PAGE_ACCESS_TOKEN is not configured')
    return null
  }

  try {
    const res = await fetch(`${FB_GRAPH_URL}/${psid}?fields=first_name,last_name,profile_pic&access_token=${pageToken}`)
    if (!res.ok) {
      const errBody = await res.text()
      console.warn(`[FB Profile] Facebook API profile error ${res.status}: ${errBody}`)
      return null
    }

    const data = await res.json()
    const name = [data.first_name, data.last_name].filter(Boolean).join(' ')
    return {
      name: name || 'Khách ẩn danh',
      avatar_url: data.profile_pic || null
    }
  } catch (err) {
    console.error('[FB Profile] Failed to fetch Facebook profile:', err)
    return null
  }
}
