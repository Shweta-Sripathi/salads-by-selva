import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Printer, Star, LifeBuoy, XCircle, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, StatusBadge, Modal, SkeletonCard } from '../../components/ui/BrandPrimitives';

const STEPS = ['PENDING_PAYMENT', 'PAYMENT_VERIFIED', 'CONFIRMED', 'PREPARING', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export default function OrderDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [reviewItem, setReviewItem] = useState<any>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'ORDER_ISSUE', description: '' });

  const { data: order, isLoading } = useQuery({
    queryKey: ['order-detail', id],
    queryFn: async () => (await api.get(`/orders/${id}`)).data.data,
    refetchInterval: 20000,
  });

  const { data: invoice } = useQuery({
    queryKey: ['order-invoice', id],
    queryFn: async () => (await api.get(`/orders/${id}/invoice`)).data.data,
    enabled: invoiceOpen && Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: async () => (await api.put(`/orders/${id}/cancel`, { reason: 'Cancelled by customer' })).data,
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ['order-detail', id] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Cannot cancel'),
  });

  const reviewMutation = useMutation({
    mutationFn: async () =>
      (await api.post('/reviews', { orderId: id, menuItemId: reviewItem.menu_item_id, rating, comment })).data,
    onSuccess: () => {
      toast.success('Thanks for reviewing!');
      setReviewItem(null);
      setComment('');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Review failed'),
  });

  const ticketMutation = useMutation({
    mutationFn: async () => (await api.post('/support', { orderId: id, ...ticketForm })).data,
    onSuccess: () => {
      toast.success('Support ticket raised! Our team will respond shortly.');
      setTicketOpen(false);
      setTicketForm({ subject: '', category: 'ORDER_ISSUE', description: '' });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Could not submit ticket'),
  });

  if (isLoading) return <SkeletonCard className="h-96" />;
  if (!order) return <p className="text-center py-12">Order not found.</p>;

  const activeIdx = STEPS.indexOf(order.status);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <Link to="/app/customer/orders" className="inline-flex items-center gap-2 text-sm text-[var(--color-muted)] hover:text-[var(--color-primary)]">
          <ArrowLeft className="w-4 h-4" /> Back to Orders
        </Link>
        <div className="flex flex-wrap gap-2">
          <PillButton size="sm" variant="secondary" onClick={() => setInvoiceOpen(true)}>
            <Printer className="w-4 h-4" /> GST Invoice
          </PillButton>
          <PillButton size="sm" variant="secondary" onClick={() => setTicketOpen(true)}>
            <LifeBuoy className="w-4 h-4" /> Need Help?
          </PillButton>
          {['PENDING_PAYMENT', 'PAYMENT_VERIFIED', 'CONFIRMED'].includes(order.status) && (
            <PillButton size="sm" variant="danger" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}>
              <XCircle className="w-4 h-4" /> Cancel Order
            </PillButton>
          )}
        </div>
      </div>

      {/* Live Order Stepper */}
      <BrandCard className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[var(--color-primary)]">{order.order_number}</h1>
            <p className="text-xs text-[var(--color-muted)] mt-1">
              Scheduled Delivery: {order.delivery_date} ({order.delivery_slot_code})
            </p>
          </div>
          <StatusBadge status={order.status} />
        </div>

        {order.status !== 'CANCELLED' && (
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 pt-2">
            {STEPS.map((st, idx) => {
              const done = idx <= activeIdx;
              return (
                <div
                  key={st}
                  className={`p-2.5 rounded-2xl text-center border text-[10px] font-semibold ${
                    done
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                      : 'bg-[var(--color-bg)] text-[var(--color-muted)] border-[var(--color-border)]'
                  }`}
                >
                  <CheckCircle2 className={`w-4 h-4 mx-auto mb-1 ${done ? 'opacity-100' : 'opacity-25'}`} />
                  {st.replace(/_/g, ' ')}
                </div>
              );
            })}
          </div>
        )}
      </BrandCard>

      {/* Items + Pricing */}
      <BrandCard className="p-6 space-y-4">
        <h2 className="font-serif text-xl font-semibold text-[var(--color-primary)]">Items Ordered</h2>
        <div className="divide-y divide-[var(--color-border)]">
          {(order.order_items || []).map((item: any) => (
            <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-[var(--color-primary)]">
                  {item.item_name}{' '}
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
                    {item.size === 'LARGE' ? 'Large' : 'Regular'} {item.serving_size && `· ${item.serving_size}`}
                  </span>
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  ₹{Number(item.unit_price)} × {item.quantity}
                  {item.special_instructions && ` · Note: ${item.special_instructions}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {order.status === 'DELIVERED' && (
                  <PillButton size="sm" variant="secondary" onClick={() => setReviewItem(item)}>
                    <Star className="w-3.5 h-3.5" /> Rate Dish
                  </PillButton>
                )}
                <span className="font-bold text-sm">₹{Number(item.line_total).toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] space-y-1.5 text-xs">
          <div className="flex justify-between"><span>Subtotal</span><span>₹{Number(order.subtotal).toFixed(2)}</span></div>
          {Number(order.discount_amount) > 0 && (
            <div className="flex justify-between text-emerald-700"><span>Discount ({order.coupon_code})</span><span>-₹{Number(order.discount_amount).toFixed(2)}</span></div>
          )}
          <div className="flex justify-between"><span>Delivery</span><span>₹{Number(order.delivery_fee).toFixed(2)}</span></div>
          <div className="flex justify-between"><span>GST ({order.gst_rate}%)</span><span>₹{Number(order.gst_amount).toFixed(2)}</span></div>
          <div className="flex justify-between font-serif text-lg font-bold text-[var(--color-primary)] pt-2 border-t border-[var(--color-border)]">
            <span>Total Paid</span><span>₹{Number(order.total_amount).toFixed(2)}</span>
          </div>
        </div>
      </BrandCard>

      {/* GST Invoice Modal */}
      <Modal open={invoiceOpen} onClose={() => setInvoiceOpen(false)} title="Tax Invoice (GST)" maxWidth="max-w-2xl">
        {invoice ? (
          <div className="space-y-4 text-xs">
            <div className="flex justify-between items-start border-b border-[var(--color-border)] pb-4">
              <div>
                <h4 className="font-serif text-xl font-bold text-[var(--color-primary)]">{invoice.seller.name}</h4>
                <p>{invoice.seller.address}</p>
                <p>GSTIN: {invoice.seller.gstin} · FSSAI: {invoice.seller.fssai}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">{invoice.invoiceNumber}</p>
                <p>Order: {invoice.orderNumber}</p>
                <p>Delivery: {invoice.deliveryDate}</p>
              </div>
            </div>
            <div>
              <p className="font-semibold">Billed To: {invoice.buyer.name}</p>
              <p>{invoice.buyer.address?.street}, {invoice.buyer.address?.locality}, {invoice.buyer.address?.city} - {invoice.buyer.address?.postalCode}</p>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)]">
                  <th className="py-2">Item</th><th>Size</th><th>Qty</th><th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((it: any) => (
                  <tr key={it.id} className="border-b border-[var(--color-border)]/50">
                    <td className="py-2">{it.item_name}</td>
                    <td>{it.size}</td>
                    <td>{it.quantity}</td>
                    <td className="text-right">₹{Number(it.line_total).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="space-y-1 text-right">
              <p>Subtotal: ₹{invoice.summary.subtotal.toFixed(2)}</p>
              <p>CGST ({invoice.summary.gstRate / 2}%): ₹{invoice.summary.cgst.toFixed(2)} · SGST ({invoice.summary.gstRate / 2}%): ₹{invoice.summary.sgst.toFixed(2)}</p>
              <p className="text-base font-bold text-[var(--color-primary)]">Grand Total: ₹{invoice.summary.totalAmount.toFixed(2)}</p>
            </div>
            <PillButton className="w-full no-print" onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print / Save as PDF
            </PillButton>
          </div>
        ) : (
          <SkeletonCard className="h-48" />
        )}
      </Modal>

      {/* Verified Review Modal */}
      <Modal open={Boolean(reviewItem)} onClose={() => setReviewItem(null)} title={`Rate ${reviewItem?.item_name || ''}`}>
        <div className="space-y-4">
          <div className="flex justify-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setRating(n)} className="cursor-pointer">
                <Star className={`w-8 h-8 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="How was the freshness, crunch, and taste?"
            className="w-full p-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
          />
          <PillButton className="w-full" onClick={() => reviewMutation.mutate()} disabled={reviewMutation.isPending}>
            Submit Verified Review
          </PillButton>
        </div>
      </Modal>

      {/* Support Ticket Modal */}
      <Modal open={ticketOpen} onClose={() => setTicketOpen(false)} title="Raise Support Ticket">
        <div className="space-y-3">
          <select
            value={ticketForm.category}
            onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
            className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
          >
            <option value="ORDER_ISSUE">Order Issue</option>
            <option value="DELIVERY_DELAY">Delivery Delay</option>
            <option value="QUALITY">Freshness / Quality</option>
            <option value="PAYMENT">Payment Verification</option>
          </select>
          <input
            value={ticketForm.subject}
            onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
            placeholder="Brief subject"
            className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
          />
          <textarea
            rows={4}
            value={ticketForm.description}
            onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
            placeholder="Tell us what went wrong so Selva’s team can make it right..."
            className="w-full p-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
          />
          <PillButton className="w-full" onClick={() => ticketMutation.mutate()} disabled={ticketMutation.isPending}>
            Submit Ticket
          </PillButton>
        </div>
      </Modal>
    </div>
  );
}
