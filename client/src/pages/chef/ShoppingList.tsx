import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { RefreshCw, CheckSquare, Square, Save, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, EmptyState, SkeletonCard } from '../../components/ui/BrandPrimitives';

export default function ShoppingList() {
  const qc = useQueryClient();
  const [date, setDate] = useState(format(addDays(new Date(), 1), 'yyyy-MM-dd'));
  const [editedItems, setEditedItems] = useState<any[] | null>(null);

  const { data: list, isLoading } = useQuery({
    queryKey: ['shopping-list', date],
    queryFn: async () => {
      const res = (await api.get('/kitchen/shopping-list', { params: { date } })).data.data;
      setEditedItems(res?.items || []);
      return res;
    },
  });

  const regenMutation = useMutation({
    mutationFn: async () => (await api.post('/kitchen/shopping-list/generate', { date })).data,
    onSuccess: (res) => {
      setEditedItems(res.data.items || []);
      toast.success('Shopping list recomputed from live orders & current stock!');
      qc.invalidateQueries({ queryKey: ['shopping-list', date] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (status?: string) =>
      (await api.put(`/kitchen/shopping-list/${list.id}`, { items: editedItems, status: status || list.status })).data,
    onSuccess: () => {
      toast.success('Shopping list saved!');
      qc.invalidateQueries({ queryKey: ['shopping-list', date] });
    },
  });

  const items = editedItems ?? list?.items ?? [];
  const estTotal = items.reduce((s: number, i: any) => s + Number(i.needToBuy || 0) * Number(i.unitCost || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Auto Shopping List</h1>
          <p className="text-sm text-[var(--color-muted)]">
            Compares tomorrow’s confirmed orders + active subscriptions vs current inventory
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-4 py-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-sm" />
          <PillButton size="sm" variant="secondary" onClick={() => regenMutation.mutate()} disabled={regenMutation.isPending}>
            <RefreshCw className="w-4 h-4" /> Recompute
          </PillButton>
          <PillButton size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4" /> Print
          </PillButton>
        </div>
      </div>

      {isLoading ? (
        <SkeletonCard className="h-64" />
      ) : items.length === 0 ? (
        <EmptyState
          title="Nothing to buy for this date!"
          description="Your current kitchen inventory covers all confirmed orders and minimum stock thresholds."
        />
      ) : (
        <BrandCard className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
            <div>
              <p className="text-xs text-[var(--color-muted)]">Market Run Date: <strong>{date}</strong> · Status: <strong>{list?.status}</strong></p>
              <p className="font-serif text-2xl font-bold text-[var(--color-primary)]">Est. Market Cost: ₹{estTotal.toFixed(0)}</p>
            </div>
            <div className="flex gap-2 no-print">
              <PillButton size="sm" variant="secondary" onClick={() => saveMutation.mutate('DRAFT')}>
                <Save className="w-3.5 h-3.5" /> Save Edits
              </PillButton>
              <PillButton size="sm" onClick={() => saveMutation.mutate('FINALIZED')}>
                Finalize List
              </PillButton>
            </div>
          </div>

          <div className="space-y-2.5">
            {items.map((item: any, idx: number) => (
              <div
                key={item.inventoryId || idx}
                className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                  item.purchased ? 'bg-emerald-50/60 dark:bg-emerald-950/30 opacity-70' : 'bg-[var(--color-bg)]'
                } border-[var(--color-border)]`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setEditedItems((prev) =>
                      (prev || []).map((r, i) => (i === idx ? { ...r, purchased: !r.purchased } : r))
                    )
                  }
                  className="flex items-center gap-3 text-left cursor-pointer"
                >
                  {item.purchased ? (
                    <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
                  )}
                  <div>
                    <p className={`font-semibold text-sm ${item.purchased ? 'line-through' : 'text-[var(--color-primary)]'}`}>
                      {item.itemName}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      In stock: {item.currentStock} {item.unit} · Tomorrow demand: {item.requiredQty} {item.unit} · {item.supplier || 'Market'}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-[var(--color-muted)]">Buy:</span>
                    <input
                      type="number"
                      step="0.1"
                      value={item.needToBuy}
                      onChange={(e) =>
                        setEditedItems((prev) =>
                          (prev || []).map((r, i) => (i === idx ? { ...r, needToBuy: Number(e.target.value) } : r))
                        )
                      }
                      className="w-20 px-2.5 py-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-center"
                    />
                    <span className="text-xs font-medium">{item.unit}</span>
                  </div>
                  <span className="font-semibold text-sm text-[var(--color-primary)] w-20 text-right">
                    ₹{(Number(item.needToBuy || 0) * Number(item.unitCost || 0)).toFixed(0)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </BrandCard>
      )}
    </div>
  );
}
