-- ============================================================
-- Migration 002: Fixes & Improvements
-- Run this after 001_initial_schema.sql
-- ============================================================

-- FIX W4: Add avatar_url column to customers (referenced in code but missing from schema)
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- FIX W1: Add unique constraint on bookings.conversation_id to prevent duplicate
-- bookings created by Facebook webhook retries.
-- A conversation can have at most one pending/confirmed booking at a time.
ALTER TABLE bookings
  ADD CONSTRAINT bookings_conversation_id_unique UNIQUE (conversation_id);

-- FIX I5: Add helpful index for looking up conversations by updated_at (dashboard sort)
CREATE INDEX IF NOT EXISTS idx_conversations_salon_updated
  ON conversations(salon_id, updated_at DESC);

-- Add fb_mid column to messages for idempotency (if not already present)
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS fb_mid TEXT UNIQUE;

-- ============================================================
-- Enable Realtime on key tables (for dashboard live updates)
-- Run in Supabase Dashboard → Database → Replication → Tables
-- Or via SQL:
-- ============================================================
-- ALTER PUBLICATION supabase_realtime ADD TABLE bookings;
-- ALTER PUBLICATION supabase_realtime ADD TABLE conversations;
-- Note: Uncomment the two lines above if you want Supabase Realtime
-- (requires Realtime to be enabled in your Supabase project settings)
