import { useQuery } from '@tanstack/react-query';
import api from '../../lib/api';
import { BrandCard, StatusBadge, EmptyState } from '../../components/ui/BrandPrimitives';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ChefSubscribers() {
  const { data: subs = [] } = useQuery({
    queryKey: ['chef-subscribers'],
    queryFn: async () => (await api.get('/subscriptions')).data.data,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Subscribers</h1>
        <p className="text-sm text-[var(--color-muted)]">Active Weekly, Monthly, Family &amp; Team meal plans</p>
      </div>

      {subs.length === 0 ? (
        <EmptyState title="No subscribers yet" description="Recurring customer meal plans will appear here automatically." />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {subs.map((s: any) => (
            <BrandCard key={s.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[var(--color-primary)]">{s.customer?.name}</h3>
                  <p className="text-xs text-[var(--color-muted)]">{s.customer?.phone || s.customer?.email} · {s.plan_type} ({s.delivery_slot_code})</p>
                </div>
                <StatusBadge status={s.status} />
              </div>
              <p className="text-xs text-[var(--color-muted)]">
                Period: {s.start_date} → {s.end_date} · Billing: <strong>₹{s.billing_amount}</strong>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(s.schedule || []).map((item: any, i: number) => (
                  <span key={i} className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)]">
                    {DAYS[item.dayOfWeek]}: {item.itemName} ({item.size === 'LARGE' ? 'L' : 'R'})
                  </span>
                ))}
              </div>
            </BrandCard>
          ))}
        </div>
      )}
    </div>
  );
}
