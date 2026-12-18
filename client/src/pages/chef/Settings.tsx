import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton } from '../../components/ui/BrandPrimitives';
import GPayQRCard from '../../components/GPayQRCard';

export default function ChefSettings() {
  const qc = useQueryClient();
  const [form, setForm] = useState<any>({
    kitchen_name: 'Salads by Selva',
    kitchen_address: 'Madipakkam, Chennai, Tamil Nadu 600091',
    upi_id: 'saladsbyselva@okaxis',
    upi_name: 'Selva Priya — Salads by Selva',
    upi_phone: '',
    qr_image_url: '',
    contact_email: '',
    contact_phone: '',
    whatsapp_number: '919940464150',
    instagram_url: 'https://instagram.com/saladsbyselva',
    order_cutoff_hour: 18,
    minimum_order_amount: 99,
    delivery_fee: 30,
    free_delivery_above: 399,
    gst_percentage: 5,
    gstin: '',
    fssai_number: '',
    is_kitchen_open: true,
    pincodesText: '600091, 600088, 600042, 600061, 600117, 600100, 600043, 600073',
  });

  const { data: settings } = useQuery({
    queryKey: ['chef-settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });

  useEffect(() => {
    if (settings) {
      setForm({
        ...settings,
        pincodesText: (settings.serviceable_pincodes || []).join(', '),
      });
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        order_cutoff_hour: Number(form.order_cutoff_hour),
        minimum_order_amount: Number(form.minimum_order_amount),
        delivery_fee: Number(form.delivery_fee),
        free_delivery_above: Number(form.free_delivery_above),
        gst_percentage: Number(form.gst_percentage),
        serviceable_pincodes: String(form.pincodesText || '')
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean),
      };
      return (await api.put('/settings', payload)).data;
    },
    onSuccess: () => {
      toast.success('Kitchen settings & GPay details saved!');
      qc.invalidateQueries({ queryKey: ['chef-settings'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Save failed'),
  });

  const handleQrUpload = async (file?: File) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('qrImage', file);
      const { data } = await api.post('/settings/qr-upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm((p: any) => ({ ...p, qr_image_url: data.uploaded.url }));
      toast.success('Owner GPay QR image uploaded!');
      qc.invalidateQueries({ queryKey: ['chef-settings'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'QR upload failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Kitchen Settings &amp; Owner GPay QR</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Update your kitchen address, email/phone, GPay QR code, GST %, and serviceable delivery pincodes anytime
        </p>
      </div>

      <div className="grid lg:grid-cols-[1.3fr_0.9fr] gap-6 items-start">
        <BrandCard className="p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
            <span className="font-serif text-lg font-semibold text-[var(--color-primary)]">Kitchen Operations</span>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={Boolean(form.is_kitchen_open)} onChange={(e) => setForm({ ...form, is_kitchen_open: e.target.checked })} />
              Accepting Orders
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <div className="sm:col-span-2">
              <label className="text-xs text-[var(--color-muted)]">Kitchen Address</label>
              <input value={form.kitchen_address || ''} onChange={(e) => setForm({ ...form, kitchen_address: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">Owner Contact Email</label>
              <input value={form.contact_email || ''} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">Owner Phone / WhatsApp</label>
              <input value={form.contact_phone || ''} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">Owner GPay / UPI ID</label>
              <input value={form.upi_id || ''} onChange={(e) => setForm({ ...form, upi_id: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">UPI Display Name</label>
              <input value={form.upi_name || ''} onChange={(e) => setForm({ ...form, upi_name: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">Order Cutoff Hour (24h, e.g. 18 = 6 PM)</label>
              <input type="number" min={0} max={23} value={form.order_cutoff_hour} onChange={(e) => setForm({ ...form, order_cutoff_hour: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">GST Percentage (%)</label>
              <input type="number" step="0.5" value={form.gst_percentage} onChange={(e) => setForm({ ...form, gst_percentage: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">Delivery Fee (₹)</label>
              <input type="number" value={form.delivery_fee} onChange={(e) => setForm({ ...form, delivery_fee: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">Free Delivery Above (₹)</label>
              <input type="number" value={form.free_delivery_above} onChange={(e) => setForm({ ...form, free_delivery_above: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">GSTIN (optional)</label>
              <input value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} placeholder="33XXXXX..." className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">FSSAI License No (optional)</label>
              <input value={form.fssai_number || ''} onChange={(e) => setForm({ ...form, fssai_number: e.target.value })} placeholder="224XXXX..." className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-[var(--color-muted)]">Serviceable Delivery Pincodes (comma-separated)</label>
              <input value={form.pincodesText || ''} onChange={(e) => setForm({ ...form, pincodesText: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]" />
            </div>
          </div>

          <PillButton onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save className="w-4 h-4" /> Save Settings
          </PillButton>
        </BrandCard>

        {/* Live Owner GPay QR Preview + Upload */}
        <BrandCard className="p-6 space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[var(--color-primary)] text-center">Live Checkout GPay QR</h2>
          <GPayQRCard
            upiId={form.upi_id}
            upiName={form.upi_name}
            upiPhone={form.upi_phone}
            qrImageUrl={form.qr_image_url}
          />
          <label className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-contrast)] text-xs font-semibold cursor-pointer">
            <Upload className="w-4 h-4" /> Upload Real Owner GPay QR Image
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleQrUpload(e.target.files?.[0])} />
          </label>
        </BrandCard>
      </div>
    </div>
  );
}
