import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, StatusBadge, Modal, EmptyState } from '../../components/ui/BrandPrimitives';

export default function AdminOrders() {
  const qc = useQueryClient();
  const [refundOrder, setRefundOrder] = useState<any>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const { data } = useQuery({
    queryKey: ['admin-all-orders'],
    queryFn: async () => (await api.get('/orders', { params: { limit: 50 } })).data,
  });

  const refundMutation = useMutation({
    mutationFn: async () => {
      const payId = refundOrder.payments?.[0]?.id;
      if (!payId) throw new Error('No payment record attached to this order');
      return (await api.post(`/payments/${payId}/refund`, { amount: Number(refundAmount), reason: refundReason })).data;
    },
    onSuccess: () => {
      toast.success('UPI Refund recorded!');
      setRefundOrder(null);
      qc.invalidateQueries({ queryKey: ['admin-all-orders'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || e.message || 'Refund failed'),
  });

  const orders = data?.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">All Orders &amp; UPI Refunds</h1>
        <p className="text-sm text-[var(--color-muted)]">Complete order history across the kitchen</p>
      </div>

      {orders.length === 0 ? (
        <EmptyState title="No orders recorded yet" description="Orders will appear here as customers check out." />
      ) : (
        <div className="space-y-3">
          {orders.map((o: any) => (
            <BrandCard key={o.id} className="p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-serif font-bold text-lg text-[var(--color-primary)]">{o.order_number}</span>
                  <StatusBadge status={o.status} />
                </div>
                <p className="text-xs text-[var(--color-muted)] mt-1">
                  {o.customer?.name} · {o.delivery_date} ({o.delivery_slot_code})
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-serif text-xl font-bold text-[var(--color-primary)]">₹{Number(o.total_amount).toFixed(2)}</span>
                {o.payments?.[0] && o.payments[0].status !== 'REFUNDED' && (
                  <PillButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setRefundOrder(o);
                      setRefundAmount(String(o.total_amount));
                      setRefundReason('');
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Log Refund
                  </PillButton>
                )}
              </div>
            </BrandCard>
          ))}
        </div>
      )}

      <Modal open={Boolean(refundOrder)} onClose={() => setRefundOrder(null)} title={`Record UPI Refund — ${refundOrder?.order_number || ''}`}>
        <div className="space-y-3">
          <input type="number" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder="Refund Amount (₹)" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Reason / UPI Refund Ref" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <PillButton className="w-full" onClick={() => refundMutation.mutate()}>Confirm Refund Log</PillButton>
        </div>
      </Modal>
    </div>
  );
}
