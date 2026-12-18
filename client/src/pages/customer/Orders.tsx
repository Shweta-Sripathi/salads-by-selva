import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, ChevronRight } from 'lucide-react';
import api from '../../lib/api';
import { BrandCard, PillButton, StatusBadge, EmptyState, SkeletonCard } from '../../components/ui/BrandPrimitives';

export default function Orders() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['my-orders', status, page],
    queryFn: async () => (await api.get('/orders/my', { params: { status: status || undefined, page } })).data,
  });

  const orders = data?.data || [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">My Orders</h1>
          <p className="text-sm text-[var(--color-muted)]">Track live preparation, download GST invoices &amp; rate bowls</p>
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="px-4 py-2.5 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-sm"
        >
          <option value="">All Statuses</option>
          <option value="PENDING_PAYMENT">Pending Payment</option>
          <option value="PAYMENT_VERIFIED">Payment Verified</option>
          <option value="PREPARING">Preparing</option>
          <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
          <option value="DELIVERED">Delivered</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => <SkeletonCard key={n} className="h-32" />)}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Place your first fresh salad bowl order from Salads by Selva!"
          action={<Link to="/menu"><PillButton>Explore Menu</PillButton></Link>}
        />
      ) : (
        <div className="space-y-4">
          {orders.map((o: any) => (
            <Link key={o.id} to={`/app/customer/orders/${o.id}`}>
              <BrandCard className="p-5 hover:border-[var(--color-primary)]/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-serif font-bold text-lg text-[var(--color-primary)]">{o.order_number}</span>
                    <StatusBadge status={o.status} />
                  </div>
                  <p className="text-xs text-[var(--color-muted)] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    Delivery: {o.delivery_date} · {o.delivery_slot_code}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(o.order_items || []).map((it: any) => (
                      <span
                        key={it.id}
                        className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)]"
                      >
                        {it.item_name} ({it.size === 'LARGE' ? 'L' : 'R'}) × {it.quantity}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="text-right">
                    <p className="text-xs text-[var(--color-muted)]">Total</p>
                    <p className="font-serif text-xl font-bold text-[var(--color-primary)]">₹{Number(o.total_amount).toFixed(2)}</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[var(--color-muted)]" />
                </div>
              </BrandCard>
            </Link>
          ))}
        </div>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex justify-center gap-2">
          <PillButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</PillButton>
          <span className="px-3 py-2 text-xs text-[var(--color-muted)]">Page {page} of {pagination.pages}</span>
          <PillButton size="sm" variant="secondary" disabled={page >= pagination.pages} onClick={() => setPage(page + 1)}>Next</PillButton>
        </div>
      )}
    </div>
  );
}
