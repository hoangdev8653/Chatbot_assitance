import { getFacebookUserProfile } from '../lib/facebook/profile'
import * as fs from 'fs'
import * as path from 'path'

// Read .env.local manually
try {
  const envPath = path.resolve(process.cwd(), '.env.local')
  const envContent = fs.readFileSync(envPath, 'utf8')
  envContent.split('\n').forEach(line => {
    const trimmed = line.trim()
    if (trimmed && !trimmed.startsWith('#')) {
      const parts = trimmed.split('=')
      if (parts.length >= 2) {
        const key = parts[0].trim()
        const val = parts.slice(1).join('=').trim()
        process.env[key] = val
      }
    }
  })
} catch (e) {
  console.error('Failed to load env:', e)
}

async function test() {
  const psid = '27623150687306096'
  console.log('Testing FB Profile fetch for PSID:', psid)
  const profile = await getFacebookUserProfile(psid)
  console.log('Profile fetched:', profile)
}

test()
