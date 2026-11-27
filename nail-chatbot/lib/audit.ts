import { createServiceClient } from '@/lib/supabase/server'

export async function writeAuditLog(input: {
  salonId: string
  actorId: string
  action: string
  entityType: 'booking' | 'conversation'
  entityId: string
}) {
  const { error } = await createServiceClient().from('audit_logs').insert({
    salon_id: input.salonId,
    actor_id: input.actorId,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
  })

  if (error) console.error('[Audit] Failed to write audit log:', error.message)
}
