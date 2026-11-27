-- Prevent double-booking a named staff member in the same time slot.
-- Unassigned bookings remain available for the salon to assign manually.
CREATE UNIQUE INDEX IF NOT EXISTS bookings_active_staff_slot_unique
  ON bookings (salon_id, requested_date, requested_time, preferred_staff)
  WHERE preferred_staff IS NOT NULL
    AND status IN ('pending', 'confirmed');

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  salon_id UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('booking', 'conversation')),
  entity_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_logs_salon_created_at
  ON audit_logs (salon_id, created_at DESC);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "audit_logs_salon_owner_select" ON audit_logs
  FOR SELECT USING (user_owns_salon(salon_id));
