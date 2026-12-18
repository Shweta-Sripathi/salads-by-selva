import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, X, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, StatusBadge, EmptyState } from '../../components/ui/BrandPrimitives';

export default function ChefPayments() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('PENDING');

  const { data: payments = [] } = useQuery({
    queryKey: ['chef-payments', filter],
    queryFn: async () => (await api.get('/payments', { params: filter ? { status: filter } : {} })).data.data,
  });

  const verifyMutation = useMutation({
    mutationFn: async (id: string) => (await api.put(`/payments/${id}/verify`)).data,
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ['chef-payments'] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async (id: string) =>
      (await api.put(`/payments/${id}/reject`, { reason: 'UTR/Screenshot could not be matched on GPay' })).data,
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ['chef-payments'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">GPay Payment Verification</h1>
          <p className="text-sm text-[var(--color-muted)]">Match customer UPI screenshots &amp; UTR references to confirm orders</p>
        </div>
        <div className="flex gap-2">
          {['PENDING', 'VERIFIED', 'REJECTED', ''].map((st) => (
            <PillButton key={st || 'ALL'} size="sm" variant={filter === st ? 'primary' : 'secondary'} onClick={() => setFilter(st)}>
              {st || 'All'}
            </PillButton>
          ))}
        </div>
      </div>

      {payments.length === 0 ? (
        <EmptyState title="No payment proofs in this queue" description="New GPay screenshots uploaded at checkout will appear here." />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {payments.map((p: any) => (
            <BrandCard key={p.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-serif font-bold text-lg text-[var(--color-primary)]">{p.order?.order_number}</p>
                  <p className="text-xs text-[var(--color-muted)]">{p.customer?.name} · {p.customer?.phone || p.customer?.email}</p>
                </div>
                <StatusBadge status={p.status} />
              </div>

              <div className="p-3 rounded-2xl bg-[var(--color-bg)] text-xs space-y-1">
                <p><strong>Amount:</strong> ₹{Number(p.amount).toFixed(2)}</p>
                <p><strong>UTR / Ref:</strong> {p.transaction_ref || 'Screenshot only'}</p>
                <p><strong>Delivery:</strong> {p.order?.delivery_date} ({p.order?.delivery_slot_code})</p>
              </div>

              {p.screenshot_url && (
                <a href={p.screenshot_url} target="_blank" rel="noopener noreferrer" className="block relative rounded-2xl overflow-hidden border border-[var(--color-border)] max-h-56">
                  <img src={p.screenshot_url} alt="GPay Payment Screenshot" className="w-full h-48 object-cover" />
                  <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] inline-flex items-center gap-1">
                    <ExternalLink className="w-3 h-3" /> Open Full
                  </span>
                </a>
              )}

              {p.status === 'PENDING' && (
                <div className="flex gap-2">
                  <PillButton size="sm" className="flex-1" onClick={() => verifyMutation.mutate(p.id)}>
                    <Check className="w-4 h-4" /> Verify &amp; Confirm
                  </PillButton>
                  <PillButton size="sm" variant="danger" onClick={() => rejectMutation.mutate(p.id)}>
                    <X className="w-4 h-4" /> Reject
                  </PillButton>
                </div>
              )}
            </BrandCard>
          ))}
        </div>
      )}
    </div>
  );
}
