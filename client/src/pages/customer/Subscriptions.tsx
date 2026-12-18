import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { Plus, Pause, Play, CalendarOff, XCircle, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, StatusBadge, EmptyState, Modal } from '../../components/ui/BrandPrimitives';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Subscriptions() {
  const qc = useQueryClient();
  const [builderOpen, setBuilderOpen] = useState(false);
  const [skipModalSub, setSkipModalSub] = useState<any>(null);
  const [skipDate, setSkipDate] = useState(format(addDays(new Date(), 2), 'yyyy-MM-dd'));

  const [planType, setPlanType] = useState<'WEEKLY' | 'MONTHLY' | 'FAMILY' | 'TEAM'>('WEEKLY');
  const [deliverySlot, setDeliverySlot] = useState('MORNING');
  const [startDate, setStartDate] = useState(format(addDays(new Date(), 1), 'yyyy-MM-dd'));
  const [street, setStreet] = useState('');
  const [postalCode, setPostalCode] = useState('600091');
  const [schedule, setSchedule] = useState<Array<{ dayOfWeek: number; menuItemId: string; size: 'REGULAR' | 'LARGE'; quantity: number }>>([]);
  const [quote, setQuote] = useState<any>(null);

  const { data: subs = [] } = useQuery({
    queryKey: ['my-subscriptions'],
    queryFn: async () => (await api.get('/subscriptions/my')).data.data,
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['menu-items-sub'],
    queryFn: async () => (await api.get('/menu/items')).data.data,
  });

  const toggleDayItem = (dayIdx: number, menuItemId: string, size: 'REGULAR' | 'LARGE' = 'REGULAR') => {
    setSchedule((prev) => {
      const filtered = prev.filter((s) => s.dayOfWeek !== dayIdx);
      if (!menuItemId) return filtered;
      return [...filtered, { dayOfWeek: dayIdx, menuItemId, size, quantity: 1 }];
    });
  };

  const handlePreviewQuote = async () => {
    if (schedule.length === 0) return toast.error('Pick at least one weekday bowl');
    try {
      const { data } = await api.post('/subscriptions/quote', { planType, schedule, startDate });
      setQuote(data.data);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Quote failed');
    }
  };

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/subscriptions', {
          planType,
          schedule,
          deliverySlot,
          startDate,
          deliveryAddress: { street, locality: 'Madipakkam', city: 'Chennai', state: 'Tamil Nadu', postalCode },
        })
      ).data,
    onSuccess: () => {
      toast.success('Subscription activated!');
      setBuilderOpen(false);
      setSchedule([]);
      setQuote(null);
      qc.invalidateQueries({ queryKey: ['my-subscriptions'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to create subscription'),
  });

  const actionMutation = useMutation({
    mutationFn: async ({ id, action, body }: { id: string; action: string; body?: any }) =>
      (await api.put(`/subscriptions/${id}/${action}`, body || {})).data,
    onSuccess: (res) => {
      toast.success(res.message);
      setSkipModalSub(null);
      qc.invalidateQueries({ queryKey: ['my-subscriptions'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Action failed'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">My Meal Plans</h1>
          <p className="text-sm text-[var(--color-muted)]">
            Pause with automatic plan extensions or skip any day before 6 PM for instant proration credit
          </p>
        </div>
        <PillButton onClick={() => setBuilderOpen(true)}>
          <Plus className="w-4 h-4" /> Build New Plan
        </PillButton>
      </div>

      {subs.length === 0 ? (
        <EmptyState
          title="No active meal plans yet"
          description="Save up to 18% on Weekly, Monthly, Family, or Office Team salad plans prepared fresh daily."
          action={<PillButton onClick={() => setBuilderOpen(true)}>Build My Plan</PillButton>}
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {subs.map((sub: any) => (
            <BrandCard key={sub.id} className="p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent-ink)]">
                    {sub.plan_type} Plan · {sub.delivery_slot_code}
                  </span>
                  <h3 className="font-serif text-xl font-semibold text-[var(--color-primary)] mt-0.5">
                    ₹{Number(sub.billing_amount).toFixed(0)} <span className="text-xs font-sans font-normal text-[var(--color-muted)]">(₹{sub.per_delivery_value}/delivery)</span>
                  </h3>
                </div>
                <StatusBadge status={sub.status} />
              </div>

              <div className="text-xs text-[var(--color-muted)] flex flex-wrap gap-3">
                <span>Active: {sub.start_date} → {sub.end_date}</span>
                {Number(sub.credit_balance) > 0 && (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Proration Credit: ₹{Number(sub.credit_balance).toFixed(2)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(sub.schedule || []).map((s: any, idx: number) => (
                  <span key={idx} className="text-xs px-2.5 py-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)]">
                    <strong>{DAYS[s.dayOfWeek]}:</strong> {s.itemName} ({s.size === 'LARGE' ? 'L' : 'R'})
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--color-border)]">
                {sub.status === 'ACTIVE' && (
                  <>
                    <PillButton size="sm" variant="secondary" onClick={() => actionMutation.mutate({ id: sub.id, action: 'pause' })}>
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </PillButton>
                    <PillButton size="sm" variant="secondary" onClick={() => setSkipModalSub(sub)}>
                      <CalendarOff className="w-3.5 h-3.5" /> Skip Day
                    </PillButton>
                  </>
                )}
                {sub.status === 'PAUSED' && (
                  <PillButton size="sm" onClick={() => actionMutation.mutate({ id: sub.id, action: 'resume' })}>
                    <Play className="w-3.5 h-3.5" /> Resume &amp; Extend
                  </PillButton>
                )}
                {['ACTIVE', 'PAUSED'].includes(sub.status) && (
                  <PillButton size="sm" variant="danger" onClick={() => actionMutation.mutate({ id: sub.id, action: 'cancel' })}>
                    <XCircle className="w-3.5 h-3.5" /> Cancel
                  </PillButton>
                )}
              </div>
            </BrandCard>
          ))}
        </div>
      )}

      {/* Plan Builder Modal */}
      <Modal open={builderOpen} onClose={() => setBuilderOpen(false)} title="Build Your Meal Plan" maxWidth="max-w-2xl">
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['WEEKLY', 'MONTHLY', 'FAMILY', 'TEAM'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlanType(p)}
                className={`py-2.5 rounded-2xl text-xs font-semibold border cursor-pointer ${
                  planType === p
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                    : 'bg-[var(--color-bg)] border-[var(--color-border)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <select value={deliverySlot} onChange={(e) => setDeliverySlot(e.target.value)} className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm">
              <option value="MORNING">Morning (7:30–9:30 AM)</option>
              <option value="AFTERNOON">Afternoon (12:00–2:00 PM)</option>
              <option value="EVENING">Evening (5:30–7:30 PM)</option>
            </select>
            <input value={street} onChange={(e) => setStreet(e.target.value)} placeholder="Street Address *" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <input value={postalCode} maxLength={6} onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ''))} placeholder="Pincode (e.g. 600091)" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--color-muted)]">Pick Your Bowl Per Weekday</p>
            {[1, 2, 3, 4, 5, 6].map((dayIdx) => {
              const current = schedule.find((s) => s.dayOfWeek === dayIdx);
              const selectedMenu = menuItems.find((m: any) => m.id === current?.menuItemId);
              return (
                <div key={dayIdx} className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-[var(--color-bg)]">
                  <span className="w-10 text-xs font-bold text-[var(--color-primary)]">{DAYS[dayIdx]}</span>
                  <select
                    value={current?.menuItemId || ''}
                    onChange={(e) => toggleDayItem(dayIdx, e.target.value, current?.size || 'REGULAR')}
                    className="flex-1 min-w-44 px-3 py-1.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs"
                  >
                    <option value="">Skip {DAYS[dayIdx]}</option>
                    {menuItems.map((m: any) => (
                      <option key={m.id} value={m.id}>
                        {m.name} (Reg ₹{m.regular_price}{m.has_large_size ? ` / Lrg ₹${m.large_price}` : ''})
                      </option>
                    ))}
                  </select>
                  {selectedMenu?.has_large_size && (
                    <select
                      value={current?.size || 'REGULAR'}
                      onChange={(e) => toggleDayItem(dayIdx, current!.menuItemId, e.target.value as 'REGULAR' | 'LARGE')}
                      className="px-2.5 py-1.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs"
                    >
                      <option value="REGULAR">Regular</option>
                      <option value="LARGE">Large</option>
                    </select>
                  )}
                </div>
              );
            })}
          </div>

          {quote && (
            <div className="p-4 rounded-2xl bg-[var(--color-accent-soft)] text-xs space-y-1">
              <p className="font-semibold text-[var(--color-primary)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> {quote.planLabel}: {quote.totalDeliveries} deliveries ({quote.startDate} → {quote.endDate})
              </p>
              <p>Gross: ₹{quote.grossAmount} · Plan Savings ({quote.discountPct}%): -₹{quote.planDiscount}</p>
              <p className="text-base font-serif font-bold text-[var(--color-primary)]">
                Payable: ₹{quote.billingAmount} (₹{quote.perDeliveryValue}/delivery)
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <PillButton variant="secondary" onClick={handlePreviewQuote}>Calculate Quote</PillButton>
            <PillButton className="flex-1" onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Activating...' : 'Activate Plan'}
            </PillButton>
          </div>
        </div>
      </Modal>

      {/* Skip Day Proration Modal */}
      <Modal open={Boolean(skipModalSub)} onClose={() => setSkipModalSub(null)} title="Skip a Delivery Date">
        <div className="space-y-4">
          <p className="text-xs text-[var(--color-muted)]">
            Skipping before 6:00 PM credits <strong>₹{skipModalSub?.per_delivery_value}</strong> directly to your subscription credit balance.
          </p>
          <input
            type="date"
            value={skipDate}
            onChange={(e) => setSkipDate(e.target.value)}
            className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
          />
          <PillButton
            className="w-full"
            onClick={() => actionMutation.mutate({ id: skipModalSub.id, action: 'skip', body: { date: skipDate } })}
          >
            Confirm Skip &amp; Add Credit
          </PillButton>
        </div>
      </Modal>
    </div>
  );
}
