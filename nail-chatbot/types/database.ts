export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// ─── Service & Staff types ───────────────────────────────────────────────────

export interface Service {
  name: string
  price: number
}

// ─── Database row types ──────────────────────────────────────────────────────

export interface Salon {
  id: string
  name: string
  fb_page_id: string | null
  working_hours_start: string // "HH:MM:SS"
  working_hours_end: string   // "HH:MM:SS"
  timezone: string
  services: Service[]
  staff: string[]
  owner_id: string | null
  created_at: string
  knowledge_base?: string | null
}

export interface Customer {
  id: string
  salon_id: string
  fb_psid: string
  name: string | null
  phone: string | null
  avatar_url?: string | null
  created_at: string
}

export type ConversationState =
  | 'GREETING'
  | 'ASK_SERVICE'
  | 'ASK_DATE'
  | 'ASK_TIME'
  | 'ASK_STAFF'
  | 'ASK_CONTACT'
  | 'CONFIRM_SUMMARY'
  | 'DONE'
  | 'NEEDS_HUMAN'

export interface CollectedData {
  service?: string
  date?: string      // ISO date string YYYY-MM-DD
  time?: string
  staff?: string
  name?: string
  phone?: string
}

export interface Conversation {
  id: string
  salon_id: string
  customer_id: string
  state: ConversationState
  bot_paused_until: string | null
  needs_human: boolean
  collected_data: CollectedData
  created_at: string
  updated_at: string
}

export type MessageSender = 'customer' | 'bot' | 'staff'

export interface Message {
  id: string
  conversation_id: string
  sender: MessageSender
  content: string
  created_at: string
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled'

export interface Booking {
  id: string
  conversation_id: string
  customer_id: string
  salon_id: string
  service: string
  requested_date: string  // ISO date YYYY-MM-DD
  requested_time: string
  preferred_staff: string | null
  status: BookingStatus
  notes: string | null
  created_at: string
}

// ─── Join types (with relations) ─────────────────────────────────────────────

export interface ConversationWithCustomer extends Conversation {
  customers: Customer | null
}

export interface BookingWithCustomer extends Booking {
  customers: Customer | null
}

export interface MessageWithConversation extends Message {
  conversations: Conversation | null
}
