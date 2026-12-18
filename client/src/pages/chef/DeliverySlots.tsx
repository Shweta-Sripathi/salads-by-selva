import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, Save } from 'lucide-react';
import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton } from '../../components/ui/BrandPrimitives';

export default function DeliverySlots() {
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, any>>({});

  const { data: slots = [] } = useQuery({
    queryKey: ['chef-slots'],
    queryFn: async () => (await api.get('/slots')).data.data,
  });

  useEffect(() => {
    const map: Record<string, any> = {};
    for (const s of slots) map[s.id] = { ...s };
    setDrafts(map);
  }, [slots]);

  const saveSlot = useMutation({
    mutationFn: async (slot: any) =>
      (
        await api.put(`/slots/${slot.id}`, {
          label: slot.label,
          start_time: slot.start_time,
          end_time: slot.end_time,
          max_orders: Number(slot.max_orders),
          is_active: Boolean(slot.is_active),
        })
      ).data,
    onSuccess: () => {
      toast.success('Delivery slot capacity updated!');
      qc.invalidateQueries({ queryKey: ['chef-slots'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Delivery Slot Capacity</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Cap orders per window so the kitchen is never overbooked
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {slots.map((s: any) => {
          const d = drafts[s.id] || s;
          return (
            <BrandCard key={s.id} className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-serif text-lg font-semibold text-[var(--color-primary)]">
                  <Clock className="w-4 h-4" /> {s.slot_code}
                </span>
                <label className="text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(d.is_active)}
                    onChange={(e) => setDrafts((p) => ({ ...p, [s.id]: { ...d, is_active: e.target.checked } }))}
                  />
                  Active
                </label>
              </div>
              <input
                value={d.label}
                onChange={(e) => setDrafts((p) => ({ ...p, [s.id]: { ...d, label: e.target.value } }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={d.start_time}
                  onChange={(e) => setDrafts((p) => ({ ...p, [s.id]: { ...d, start_time: e.target.value } }))}
                  placeholder="Start (07:30)"
                  className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs"
                />
                <input
                  value={d.end_time}
                  onChange={(e) => setDrafts((p) => ({ ...p, [s.id]: { ...d, end_time: e.target.value } }))}
                  placeholder="End (09:30)"
                  className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--color-muted)] mb-1">Max Orders Cap</label>
                <input
                  type="number"
                  min={1}
                  value={d.max_orders}
                  onChange={(e) => setDrafts((p) => ({ ...p, [s.id]: { ...d, max_orders: Number(e.target.value) } }))}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-bold"
                />
              </div>
              <PillButton size="sm" className="w-full" onClick={() => saveSlot.mutate(d)}>
                <Save className="w-3.5 h-3.5" /> Save Slot
              </PillButton>
            </BrandCard>
          );
        })}
      </div>
    </div>
  );
}
