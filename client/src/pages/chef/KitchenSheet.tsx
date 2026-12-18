import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Printer, Package, Truck, User } from 'lucide-react';
import api from '../../lib/api';
import { BrandCard, PillButton, EmptyState, SkeletonCard } from '../../components/ui/BrandPrimitives';

export default function KitchenSheet() {
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const { data: sheet, isLoading } = useQuery({
    queryKey: ['kitchen-sheet', date],
    queryFn: async () => (await api.get('/kitchen/sheet', { params: { date } })).data.data,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Kitchen Prep Sheet</h1>
          <p className="text-sm text-[var(--color-muted)]">Aggregated bowl counts (Regular vs Large) &amp; daily delivery list</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-4 py-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-sm"
          />
          <PillButton size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4" /> Print / PDF
          </PillButton>
        </div>
      </div>

      {isLoading ? (
        <SkeletonCard className="h-72" />
      ) : !sheet || sheet.totalOrders === 0 ? (
        <EmptyState title="No orders scheduled for this date" description="Select tomorrow’s date to preview upcoming kitchen prep." />
      ) : (
        <div className="space-y-6">
          <BrandCard className="p-6 bg-[#2C4A3B] text-[#F8F1E4] flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#EAB8C9]">Salads by Selva · Daily Kitchen Sheet</p>
              <h2 className="font-serif text-2xl font-semibold mt-1">{sheet.date}</h2>
            </div>
            <div className="flex gap-6 text-right">
              <div>
                <p className="font-serif text-3xl font-bold">{sheet.totalOrders}</p>
                <p className="text-xs opacity-80">Orders</p>
              </div>
              <div>
                <p className="font-serif text-3xl font-bold">{sheet.totalBowls}</p>
                <p className="text-xs opacity-80">Total Bowls</p>
              </div>
            </div>
          </BrandCard>

          {/* Production Summary grouped by Item + Size */}
          <BrandCard className="p-6 space-y-4">
            <h3 className="font-serif text-xl font-semibold text-[var(--color-primary)] flex items-center gap-2">
              <Package className="w-5 h-5" /> Production Summary
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {sheet.productionSummary.map((item: any) => (
                <div key={`${item.itemName}-${item.size}`} className="p-4 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm text-[var(--color-primary)]">{item.itemName}</p>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
                      {item.size === 'LARGE' ? 'Large' : 'Regular'} {item.servingSize && `· ${item.servingSize}`}
                    </span>
                  </div>
                  <span className="font-serif text-2xl font-bold text-[var(--color-primary)]">{item.totalQuantity}</span>
                </div>
              ))}
            </div>
          </BrandCard>

          {/* Delivery Cards */}
          <BrandCard className="p-6 space-y-4">
            <h3 className="font-serif text-xl font-semibold text-[var(--color-primary)] flex items-center gap-2">
              <Truck className="w-5 h-5" /> Delivery Run Sheet
            </h3>
            <div className="space-y-3">
              {sheet.deliveryList.map((d: any) => (
                <div key={d.id} className="p-4 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[var(--color-primary)]">{d.orderNumber}</span>
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)] font-semibold">
                        {d.deliverySlot}
                      </span>
                    </div>
                    <span className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                      <User className="w-3.5 h-3.5" /> {d.customer.name} · {d.customer.phone}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {d.items.map((it: any, idx: number) => (
                      <span key={idx} className="text-xs px-3 py-1 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)]">
                        {it.name} ({it.size === 'LARGE' ? 'Large' : 'Regular'}) × {it.quantity}
                        {it.specialInstructions ? ` — "${it.specialInstructions}"` : ''}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-[var(--color-muted)]">
                    📍 {d.deliveryAddress?.street}, {d.deliveryAddress?.locality}, {d.deliveryAddress?.city} - {d.deliveryAddress?.postalCode}
                  </p>
                </div>
              ))}
            </div>
          </BrandCard>
        </div>
      )}
    </div>
  );
}
