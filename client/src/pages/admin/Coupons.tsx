import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, Modal, EmptyState } from '../../components/ui/BrandPrimitives';

export default function AdminCoupons() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: '', description: '', discount_type: 'PERCENTAGE', discount_value: 10, min_order_amount: 199, max_discount_amount: 100, usage_limit: 200 });

  const { data: coupons = [] } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: async () => (await api.get('/coupons')).data.data,
  });

  const createMutation = useMutation({
    mutationFn: async () => (await api.post('/coupons', form)).data,
    onSuccess: () => {
      toast.success('Coupon launched!');
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed'),
  });

  const toggleActive = useMutation({
    mutationFn: async (c: any) => (await api.put(`/coupons/${c.id}`, { is_active: !c.is_active })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-coupons'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/coupons/${id}`)).data,
    onSuccess: () => {
      toast.success('Coupon deleted');
      qc.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Coupons &amp; Promos</h1>
          <p className="text-sm text-[var(--color-muted)]">Create percentage or flat discount codes with caps &amp; usage limits</p>
        </div>
        <PillButton size="sm" onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> New Coupon</PillButton>
      </div>

      {coupons.length === 0 ? (
        <EmptyState title="No coupons configured" description="Launch your first promo campaign for Salads by Selva customers." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {coupons.map((c: any) => (
            <BrandCard key={c.id} className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-lg text-[var(--color-primary)]">{c.code}</span>
                <button
                  type="button"
                  onClick={() => toggleActive.mutate(c)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                    c.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {c.is_active ? 'Active' : 'Paused'}
                </button>
              </div>
              <p className="text-xs text-[var(--color-muted)]">{c.description}</p>
              <p className="text-xs font-semibold">
                {c.discount_type === 'PERCENTAGE' ? `${c.discount_value}% OFF` : `₹${c.discount_value} FLAT`} · Min ₹{c.min_order_amount} · Used {c.used_count}/{c.usage_limit || '∞'}
              </p>
              <div className="flex justify-end pt-2 border-t border-[var(--color-border)]">
                <button type="button" onClick={() => deleteMutation.mutate(c.id)} className="text-rose-600 text-xs inline-flex items-center gap-1 cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </BrandCard>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Promo Coupon">
        <div className="space-y-3">
          <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="Code (e.g. WELCOME15)" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-mono" />
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value })} className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm">
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="FLAT">Flat (₹)</option>
            </select>
            <input type="number" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })} placeholder="Value" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <input type="number" value={form.min_order_amount} onChange={(e) => setForm({ ...form, min_order_amount: Number(e.target.value) })} placeholder="Min Order ₹" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <input type="number" value={form.max_discount_amount} onChange={(e) => setForm({ ...form, max_discount_amount: Number(e.target.value) })} placeholder="Max Cap ₹" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          </div>
          <PillButton className="w-full" onClick={() => createMutation.mutate()}>Launch Coupon</PillButton>
        </div>
      </Modal>
    </div>
  );
}
