-- ============================================================
-- Nail Salon Virtual Receptionist Chatbot — Initial Schema
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- Table: salons
-- ============================================================
CREATE TABLE salons (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                 TEXT NOT NULL,
  fb_page_id           TEXT UNIQUE,
  working_hours_start  TIME NOT NULL DEFAULT '08:00:00',
  working_hours_end    TIME NOT NULL DEFAULT '20:00:00',
  timezone             TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  -- services: [{"name": "Sơn gel", "price": 150000}, ...]
  services             JSONB NOT NULL DEFAULT '[]',
  -- staff: ["Thợ A", "Thợ B"]
  staff                JSONB NOT NULL DEFAULT '[]',
  -- owner_id links to Supabase Auth user
  owner_id             UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Table: customers
-- ============================================================
CREATE TABLE customers (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  salon_id    UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  fb_psid     TEXT NOT NULL,  -- Facebook Page-Scoped ID
  name        TEXT,
  phone       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(salon_id, fb_psid)
);

-- ============================================================
-- Table: conversations
-- ============================================================
CREATE TABLE conversations (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  salon_id         UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id      UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  -- State machine states: GREETING | ASK_SERVICE | ASK_DATE | ASK_TIME |
  -- ASK_STAFF | ASK_CONTACT | CONFIRM_SUMMARY | DONE | NEEDS_HUMAN
  state            TEXT NOT NULL DEFAULT 'GREETING',
  -- When not null and > now(), bot will not auto-reply
  bot_paused_until TIMESTAMPTZ,
  needs_human      BOOLEAN NOT NULL DEFAULT FALSE,
  -- Temporary storage for collected booking data during flow
  collected_data   JSONB NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Table: messages
-- ============================================================
CREATE TABLE messages (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  -- 'customer' | 'bot' | 'staff'
  sender          TEXT NOT NULL CHECK (sender IN ('customer', 'bot', 'staff')),
  content         TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Table: bookings
-- ============================================================
CREATE TABLE bookings (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id  UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  customer_id      UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  salon_id         UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  service          TEXT NOT NULL,
  requested_date   DATE NOT NULL,
  requested_time   TEXT NOT NULL,
  preferred_staff  TEXT,
  -- 'pending' | 'confirmed' | 'cancelled'
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Indexes
-- ============================================================
CREATE INDEX idx_conversations_salon_state    ON conversations(salon_id, state);
CREATE INDEX idx_conversations_salon_needs_human ON conversations(salon_id, needs_human);
CREATE INDEX idx_conversations_customer       ON conversations(customer_id);
CREATE INDEX idx_messages_conversation        ON messages(conversation_id, created_at);
CREATE INDEX idx_bookings_salon_date          ON bookings(salon_id, requested_date);
CREATE INDEX idx_bookings_status              ON bookings(salon_id, status);
CREATE INDEX idx_customers_salon_psid         ON customers(salon_id, fb_psid);

-- ============================================================
-- Trigger: auto-update conversations.updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER conversations_updated_at
  BEFORE UPDATE ON conversations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- Row Level Security (RLS)
-- ============================================================
ALTER TABLE salons        ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers     ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages      ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings      ENABLE ROW LEVEL SECURITY;

-- Salons: owner can only see their own salon
CREATE POLICY "salon_owner_select" ON salons
  FOR SELECT USING (owner_id = auth.uid());
CREATE POLICY "salon_owner_update" ON salons
  FOR UPDATE USING (owner_id = auth.uid());

-- Helper function: check if current user owns the salon
CREATE OR REPLACE FUNCTION user_owns_salon(p_salon_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM salons WHERE id = p_salon_id AND owner_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- Customers: readable by salon owner
CREATE POLICY "customers_salon_owner" ON customers
  FOR ALL USING (user_owns_salon(salon_id));

-- Conversations: readable by salon owner
CREATE POLICY "conversations_salon_owner" ON conversations
  FOR ALL USING (user_owns_salon(salon_id));

-- Messages: readable by salon owner via conversation
CREATE POLICY "messages_salon_owner" ON messages
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = conversation_id AND user_owns_salon(c.salon_id)
    )
  );

-- Bookings: readable by salon owner
CREATE POLICY "bookings_salon_owner" ON bookings
  FOR ALL USING (user_owns_salon(salon_id));

-- Service role bypass (for webhook/server-side operations using service_role key)
-- The service role key bypasses RLS by default in Supabase, so no additional
-- policies are needed for the webhook backend.
