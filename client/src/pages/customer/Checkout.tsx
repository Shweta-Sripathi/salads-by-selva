import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import {
  MapPin,
  Clock,
  Tag,
  Upload,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { useCartStore } from '../../store';
import { BrandCard, PillButton } from '../../components/ui/BrandPrimitives';
import GPayQRCard from '../../components/GPayQRCard';

export default function Checkout() {
  const navigate = useNavigate();
  const { items, couponCode, setCouponCode, clearCart } = useCartStore();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [order, setOrder] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  const now = new Date();
  const defaultDate = format(addDays(now, now.getHours() >= 18 ? 2 : 1), 'yyyy-MM-dd');

  const [address, setAddress] = useState({
    street: '',
    locality: 'Madipakkam',
    city: 'Chennai',
    state: 'Tamil Nadu',
    postalCode: '600091',
    landmark: '',
  });
  const [pinStatus, setPinStatus] = useState<{ serviceable: boolean; message: string } | null>(null);
  const [deliveryDate, setDeliveryDate] = useState(defaultDate);
  const [deliverySlot, setDeliverySlot] = useState('MORNING');
  const [notes, setNotes] = useState('');
  const [couponInput, setCouponInput] = useState(couponCode || '');
  const [preview, setPreview] = useState<any>(null);

  // Payment proof fields
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [transactionRef, setTransactionRef] = useState('');

  useEffect(() => {
    if (items.length === 0 && !order) navigate('/menu');
  }, [items.length, order, navigate]);

  const { data: savedAddresses = [] } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: async () => (await api.get('/addresses')).data.data,
  });

  const { data: slots = [] } = useQuery({
    queryKey: ['slot-availability', deliveryDate],
    queryFn: async () => (await api.get('/slots/availability', { params: { date: deliveryDate } })).data.data,
  });

  const { data: qrInfo } = useQuery({
    queryKey: ['payment-qr'],
    queryFn: async () => (await api.get('/payments/qr')).data.data,
  });

  // Auto-fill default saved address
  useEffect(() => {
    if (savedAddresses.length > 0 && !address.street) {
      const def = savedAddresses.find((a: any) => a.is_default) || savedAddresses[0];
      setAddress({
        street: def.street,
        locality: def.locality || 'Madipakkam',
        city: def.city || 'Chennai',
        state: def.state || 'Tamil Nadu',
        postalCode: def.postal_code,
        landmark: def.landmark || '',
      });
    }
  }, [savedAddresses]);

  // Fetch authoritative server pricing preview (subtotal, coupon, delivery fee, 5% GST, total)
  const refreshPreview = async (code = couponCode) => {
    if (items.length === 0) return;
    try {
      const { data } = await api.post('/orders/preview', {
        items: items.map((i) => ({ menuItemId: i.menuItemId, size: i.size, quantity: i.quantity })),
        couponCode: code,
      });
      setPreview(data.data);
    } catch (err: any) {
      if (code) {
        toast.error(err.response?.data?.message || 'Invalid coupon');
        setCouponCode('');
      }
    }
  };

  useEffect(() => {
    refreshPreview(couponCode);
  }, [items, couponCode]);

  const verifyPincode = async (pin: string) => {
    if (!/^\d{6}$/.test(pin)) {
      setPinStatus({ serviceable: false, message: 'Enter a valid 6-digit pincode' });
      return false;
    }
    try {
      const { data } = await api.get(`/slots/check-pincode/${pin}`);
      setPinStatus(data.data);
      return data.data.serviceable;
    } catch {
      return true;
    }
  };

  const handleApplyCoupon = async () => {
    const clean = couponInput.trim().toUpperCase();
    setCouponCode(clean);
    await refreshPreview(clean);
  };

  const handlePlaceOrder = async () => {
    setSubmitting(true);
    try {
      const { data } = await api.post('/orders', {
        items: items.map((i) => ({
          menuItemId: i.menuItemId,
          size: i.size,
          quantity: i.quantity,
          specialInstructions: i.specialInstructions || '',
        })),
        deliveryDate,
        deliverySlot,
        deliveryAddress: address,
        couponCode: couponCode || '',
        orderType: 'ONE_TIME',
        notes,
      });
      setOrder(data.data);
      setStep(3);
      toast.success('Order reserved! Complete your GPay QR payment below.');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not place order');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadProof = async () => {
    if (!screenshot && !transactionRef.trim()) {
      toast.error('Please upload your GPay screenshot or enter the UPI transaction ID');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('orderId', order.id);
      fd.append('amountPaid', String(order.total_amount));
      fd.append('transactionRef', transactionRef.trim());
      if (screenshot) fd.append('screenshot', screenshot);

      await api.post('/payments/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      clearCart();
      toast.success('Payment proof submitted! Chef Selva will verify shortly.');
      navigate(`/app/customer/orders/${order.id}`);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Payment upload failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Checkout</h1>
        <p className="text-sm text-[var(--color-muted)]">Fresh homemade bowls · Pay cleanly via Owner GPay QR</p>
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { n: 1, label: '1. Address & Pincode' },
          { n: 2, label: '2. Slot & Summary' },
          { n: 3, label: '3. GPay QR Proof' },
        ].map((s) => (
          <div
            key={s.n}
            className={`py-2.5 px-3 rounded-2xl text-xs font-semibold text-center border ${
              step === s.n
                ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                : step > s.n
                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)] border-[var(--color-accent)]/30'
                : 'bg-[var(--color-surface)] text-[var(--color-muted)] border-[var(--color-border)]'
            }`}
          >
            {s.label}
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1.35fr_0.85fr] gap-6 items-start">
        {/* Left: Active Step */}
        <BrandCard className="p-6 space-y-5">
          {step === 1 && (
            <>
              <h2 className="font-serif text-xl font-semibold text-[var(--color-primary)] flex items-center gap-2">
                <MapPin className="w-5 h-5" /> Delivery Address
              </h2>

              {savedAddresses.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--color-muted)]">Saved Addresses</p>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {savedAddresses.map((addr: any) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setAddress({
                            street: addr.street,
                            locality: addr.locality || 'Madipakkam',
                            city: addr.city,
                            state: addr.state,
                            postalCode: addr.postal_code,
                            landmark: addr.landmark || '',
                          });
                          verifyPincode(addr.postal_code);
                        }}
                        className={`p-3 rounded-2xl border text-left text-xs transition cursor-pointer ${
                          address.street === addr.street && address.postalCode === addr.postal_code
                            ? 'border-[var(--color-primary)] bg-[var(--color-bg)]'
                            : 'border-[var(--color-border)]'
                        }`}
                      >
                        <p className="font-semibold text-[var(--color-primary)]">{addr.label}</p>
                        <p className="text-[var(--color-muted)] mt-0.5 line-clamp-2">
                          {addr.street}, {addr.locality} - {addr.postal_code}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  value={address.street}
                  onChange={(e) => setAddress({ ...address, street: e.target.value })}
                  placeholder="Door No, Flat / Street Name *"
                  className="sm:col-span-2 px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
                <input
                  value={address.locality}
                  onChange={(e) => setAddress({ ...address, locality: e.target.value })}
                  placeholder="Area / Locality (e.g., Madipakkam)"
                  className="px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
                <input
                  value={address.landmark}
                  onChange={(e) => setAddress({ ...address, landmark: e.target.value })}
                  placeholder="Landmark (optional)"
                  className="px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
                <input
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  placeholder="City"
                  className="px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
                <input
                  value={address.postalCode}
                  maxLength={6}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, '');
                    setAddress({ ...address, postalCode: v });
                    if (v.length === 6) verifyPincode(v);
                  }}
                  placeholder="6-Digit Pincode *"
                  className="px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>

              {pinStatus && (
                <div
                  className={`p-3 rounded-2xl text-xs flex items-center gap-2 ${
                    pinStatus.serviceable
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                  }`}
                >
                  {pinStatus.serviceable ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  {pinStatus.message}
                </div>
              )}

              <PillButton
                className="w-full"
                size="lg"
                onClick={async () => {
                  if (address.street.trim().length < 3) {
                    toast.error('Please enter your complete street address');
                    return;
                  }
                  const ok = await verifyPincode(address.postalCode);
                  if (!ok) {
                    toast.error('This pincode is currently outside our delivery zone.');
                    return;
                  }
                  setStep(2);
                }}
              >
                Continue to Delivery Slot <ArrowRight className="w-4 h-4" />
              </PillButton>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="font-serif text-xl font-semibold text-[var(--color-primary)] flex items-center gap-2">
                <Clock className="w-5 h-5" /> Choose Delivery Date &amp; Slot
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1.5">
                    Delivery Date (6:00 PM cutoff for tomorrow)
                  </label>
                  <input
                    type="date"
                    min={defaultDate}
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-muted)] mb-2">
                    Live Slot Capacity
                  </label>
                  <div className="grid sm:grid-cols-3 gap-3">
                    {slots.map((slot: any) => (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={slot.is_full}
                        onClick={() => setDeliverySlot(slot.slot_code)}
                        className={`p-3.5 rounded-2xl border text-left transition cursor-pointer disabled:opacity-40 ${
                          deliverySlot === slot.slot_code
                            ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                            : 'bg-[var(--color-bg)] border-[var(--color-border)]'
                        }`}
                      >
                        <p className="text-xs font-bold">{slot.slot_code}</p>
                        <p className="text-[11px] opacity-85 mt-0.5">{slot.start_time} – {slot.end_time}</p>
                        <p className="text-[10px] mt-2 font-semibold">
                          {slot.is_full ? 'Slot Full' : `${slot.remaining_capacity} spots left`}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery gate code or kitchen instructions (optional)"
                  className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>

              <div className="flex gap-3">
                <PillButton variant="secondary" onClick={() => setStep(1)}>
                  Back
                </PillButton>
                <PillButton className="flex-1" size="lg" disabled={submitting} onClick={handlePlaceOrder}>
                  {submitting ? 'Reserving Kitchen Slot...' : 'Place Order & Pay via GPay QR'}
                </PillButton>
              </div>
            </>
          )}

          {step === 3 && order && (
            <div className="space-y-6">
              <div className="text-center">
                <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 mb-2">
                  Order #{order.order_number} Reserved
                </span>
                <h2 className="font-serif text-2xl font-semibold text-[var(--color-primary)]">
                  Scan &amp; Pay with Google Pay / UPI
                </h2>
                <p className="text-xs text-[var(--color-muted)] mt-1">
                  Once you pay, upload your screenshot or enter the 12-digit UTR number below so Chef Selva can confirm.
                </p>
              </div>

              <GPayQRCard
                upiId={qrInfo?.upiId}
                upiName={qrInfo?.upiName}
                upiPhone={qrInfo?.upiPhone}
                qrImageUrl={qrInfo?.qrImageUrl}
                amount={Number(order.total_amount)}
              />

              <div className="space-y-3 pt-2">
                <input
                  type="text"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="UPI Transaction ID / UTR Number (e.g. 435198201234)"
                  className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
                <label className="flex items-center justify-center gap-2 p-4 rounded-2xl border-2 border-dashed border-[var(--color-accent)]/50 bg-[var(--color-bg)] cursor-pointer text-sm text-[var(--color-primary)]">
                  <Upload className="w-4 h-4" />
                  <span>{screenshot ? screenshot.name : 'Upload GPay Payment Screenshot (JPEG/PNG)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setScreenshot(e.target.files?.[0] || null)}
                  />
                </label>

                <PillButton className="w-full" size="lg" disabled={submitting} onClick={handleUploadProof}>
                  {submitting ? 'Submitting Proof...' : 'Submit Payment Proof'}
                </PillButton>
              </div>
            </div>
          )}
        </BrandCard>

        {/* Right: Order Breakdown & Promo Code */}
        <BrandCard className="p-6 space-y-4">
          <h3 className="font-serif text-lg font-semibold text-[var(--color-primary)]">Order Summary</h3>
          <div className="space-y-2.5 max-h-60 overflow-y-auto">
            {items.map((item) => (
              <div key={item.key} className="flex justify-between text-xs gap-2">
                <span>
                  <strong className="text-[var(--color-primary)]">{item.name}</strong> ({item.size === 'LARGE' ? 'Large' : 'Regular'}) × {item.quantity}
                </span>
                <span className="font-semibold">₹{(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>

          {step < 3 && (
            <div className="flex gap-2 pt-2 border-t border-[var(--color-border)]">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Promo code (e.g. FRESH10)"
                  className="w-full pl-9 pr-3 py-2 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-xs"
                />
              </div>
              <PillButton size="sm" variant="secondary" onClick={handleApplyCoupon}>
                Apply
              </PillButton>
            </div>
          )}

          {preview && (
            <div className="space-y-2 pt-3 border-t border-[var(--color-border)] text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--color-muted)]">Subtotal</span>
                <span>₹{preview.subtotal.toFixed(2)}</span>
              </div>
              {preview.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-300 font-medium">
                  <span>Coupon ({preview.coupon?.code})</span>
                  <span>-₹{preview.discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[var(--color-muted)]">Delivery Fee</span>
                <span>{preview.deliveryFee === 0 ? 'FREE' : `₹${preview.deliveryFee.toFixed(2)}`}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-muted)]">GST ({preview.gstRate}%)</span>
                <span>₹{preview.gstAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[var(--color-border)] text-base font-serif font-bold text-[var(--color-primary)]">
                <span>Total Payable</span>
                <span>₹{preview.totalAmount.toFixed(2)}</span>
              </div>
            </div>
          )}
        </BrandCard>
      </div>
    </div>
  );
}
