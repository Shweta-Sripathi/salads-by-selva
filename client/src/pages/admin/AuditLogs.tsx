import { useQuery } from '@tanstack/react-query';
import api from '../../lib/api';
import { BrandCard, EmptyState } from '../../components/ui/BrandPrimitives';

export default function AdminAuditLogs() {
  const { data: logs = [] } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => (await api.get('/admin/audit-logs')).data.data,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Audit Trail</h1>
        <p className="text-sm text-[var(--color-muted)]">Immutable record of Admin &amp; Chef actions for team accountability</p>
      </div>

      {logs.length === 0 ? (
        <EmptyState title="No audit events yet" description="Menu edits, inventory updates, payment verifications, and RBAC changes are logged automatically." />
      ) : (
        <div className="space-y-2.5">
          {logs.map((l: any) => (
            <BrandCard key={l.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-bold text-[var(--color-primary)]">{l.action}</span>
                <span className="text-[var(--color-muted)]"> · {l.entity_type}</span>
                <p className="text-[var(--color-muted)] mt-0.5">
                  By <strong>{l.actor_email}</strong> ({l.actor_role})
                </p>
              </div>
              <span className="text-[11px] text-[var(--color-muted)]">{new Date(l.created_at).toLocaleString()}</span>
            </BrandCard>
          ))}
        </div>
      )}
    </div>
  );
}
