import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, StatusBadge, EmptyState, SkeletonCard } from '../../components/ui/BrandPrimitives';

const NEXT_STATUS: Record<string, string> = {
  PAYMENT_VERIFIED: 'CONFIRMED',
  CONFIRMED: 'PREPARING',
  PREPARING: 'PACKED',
  PACKED: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
};

export default function ChefOrders() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [date, setDate] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['chef-orders', status, date],
    queryFn: async () =>
      (await api.get('/orders', { params: { status: status || undefined, date: date || undefined } })).data,
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, nextStatus }: { id: string; nextStatus: string }) =>
      (await api.put(`/orders/${id}/status`, { status: nextStatus })).data,
    onSuccess: () => {
      toast.success('Order status updated & customer notified!');
      qc.invalidateQueries({ queryKey: ['chef-orders'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Update failed'),
  });

  const orders = data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Kitchen Orders</h1>
          <p className="text-sm text-[var(--color-muted)]">One-tap status updates — WhatsApp &amp; email alerts fire automatically</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3.5 py-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-xs" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3.5 py-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-xs">
            <option value="">All Statuses</option>
            <option value="PENDING_PAYMENT">Pending Payment</option>
            <option value="PAYMENT_VERIFIED">Payment Verified</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PREPARING">Preparing</option>
            <option value="PACKED">Packed</option>
            <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
            <option value="DELIVERED">Delivered</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <SkeletonCard className="h-64" />
      ) : orders.length === 0 ? (
        <EmptyState title="No orders match this filter" description="Switch date or clear status filter to see all incoming bowls." />
      ) : (
        <div className="space-y-3">
          {orders.map((o: any) => {
            const nextSt = NEXT_STATUS[o.status];
            return (
              <BrandCard key={o.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif font-bold text-lg text-[var(--color-primary)]">{o.order_number}</span>
                      <StatusBadge status={o.status} />
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--color-bg)] font-semibold">
                        {o.delivery_date} · {o.delivery_slot_code}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-muted)] mt-1 flex items-center gap-2">
                      <strong>{o.customer?.name}</strong>
                      {o.customer?.phone && (
                        <a href={`tel:${o.customer.phone}`} className="inline-flex items-center gap-1 underline">
                          <Phone className="w-3 h-3" /> {o.customer.phone}
                        </a>
                      )}
                    </p>
                  </div>
                  <span className="font-serif text-xl font-bold text-[var(--color-primary)]">₹{Number(o.total_amount).toFixed(0)}</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(o.order_items || []).map((it: any) => (
                    <span key={it.id} className="text-xs px-3 py-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)]">
                      {it.item_name} ({it.size === 'LARGE' ? 'Large' : 'Regular'}) × {it.quantity}
                    </span>
                  ))}
                </div>

                <p className="text-xs text-[var(--color-muted)]">
                  📍 {o.delivery_address?.street}, {o.delivery_address?.locality} - {o.delivery_address?.postalCode}
                </p>

                {nextSt && (
                  <div className="pt-2 border-t border-[var(--color-border)] flex justify-end">
                    <PillButton
                      size="sm"
                      onClick={() => updateStatus.mutate({ id: o.id, nextStatus: nextSt })}
                      disabled={updateStatus.isPending}
                    >
                      <CheckCircle2 className="w-4 h-4" /> Mark as {nextSt.replace(/_/g, ' ')}
                    </PillButton>
                  </div>
                )}
              </BrandCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
