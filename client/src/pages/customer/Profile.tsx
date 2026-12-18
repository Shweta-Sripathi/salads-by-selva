import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { User, MapPin, Heart, LifeBuoy, Plus, Trash2, Award } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { useAuthStore } from '../../store';
import { BrandCard, PillButton, StatusBadge, EmptyState, Modal } from '../../components/ui/BrandPrimitives';

export default function Profile() {
  const { user, updateUser } = useAuthStore();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'profile' | 'addresses' | 'wishlist' | 'tickets'>('profile');
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [addrModal, setAddrModal] = useState(false);
  const [addrForm, setAddrForm] = useState({ label: 'Home', street: '', locality: 'Madipakkam', city: 'Chennai', state: 'Tamil Nadu', postal_code: '600091', landmark: '', is_default: true });

  const { data: addresses = [] } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: async () => (await api.get('/addresses')).data.data,
  });

  const { data: wishlist = [] } = useQuery({
    queryKey: ['my-wishlist'],
    queryFn: async () => (await api.get('/reviews/wishlist')).data.data,
  });

  const { data: tickets = [] } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: async () => (await api.get('/support/my')).data.data,
  });

  const saveProfile = useMutation({
    mutationFn: async () => (await api.put('/auth/profile', { name, phone })).data,
    onSuccess: (res) => {
      updateUser(res.user);
      toast.success('Profile updated!');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Update failed'),
  });

  const addAddress = useMutation({
    mutationFn: async () => (await api.post('/addresses', addrForm)).data,
    onSuccess: () => {
      toast.success('Address saved!');
      setAddrModal(false);
      qc.invalidateQueries({ queryKey: ['my-addresses'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to save address'),
  });

  const deleteAddress = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/addresses/${id}`)).data,
    onSuccess: () => {
      toast.success('Address removed');
      qc.invalidateQueries({ queryKey: ['my-addresses'] });
    },
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">My Account</h1>
          <p className="text-sm text-[var(--color-muted)]">{user?.email}</p>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)] text-xs font-semibold">
          <Award className="w-4 h-4" /> {user?.loyalty_points || 0} Healthy Habit Points
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'profile', label: 'Profile', icon: User },
          { id: 'addresses', label: `Addresses (${addresses.length})`, icon: MapPin },
          { id: 'wishlist', label: `Favorites (${wishlist.length})`, icon: Heart },
          { id: 'tickets', label: `Support (${tickets.length})`, icon: LifeBuoy },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)]'
                  : 'bg-[var(--color-surface)] border border-[var(--color-border)]'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <BrandCard className="p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1.5">Full Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1.5">WhatsApp / Mobile Number</label>
              <input value={phone} maxLength={10} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="10-digit mobile" className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            </div>
          </div>
          <PillButton onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
            Save Profile
          </PillButton>
        </BrandCard>
      )}

      {tab === 'addresses' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <PillButton size="sm" onClick={() => setAddrModal(true)}><Plus className="w-4 h-4" /> Add Address</PillButton>
          </div>
          {addresses.length === 0 ? (
            <EmptyState title="No saved addresses" description="Save your home or office delivery address for one-tap checkout." />
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {addresses.map((a: any) => (
                <BrandCard key={a.id} className="p-5 flex justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm text-[var(--color-primary)]">
                      {a.label} {a.is_default && <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)] ml-1">Default</span>}
                    </p>
                    <p className="text-xs text-[var(--color-muted)] mt-1">{a.street}, {a.locality}, {a.city} - {a.postal_code}</p>
                  </div>
                  <button type="button" onClick={() => deleteAddress.mutate(a.id)} className="text-[var(--color-muted)] hover:text-rose-600 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </BrandCard>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'wishlist' && (
        wishlist.length === 0 ? (
          <EmptyState title="No favorites yet" description="Tap the heart icon on any salad or detox drink to bookmark it here." />
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {wishlist.map((w: any) => (
              <Link key={w.id} to={`/products/${w.menu_item?.slug}`}>
                <BrandCard className="p-4 flex items-center gap-4 hover:border-[var(--color-primary)]/40">
                  <img src={w.menu_item?.image_url || '/logo.jpg'} alt={w.menu_item?.name} className="w-16 h-16 rounded-2xl object-cover" />
                  <div>
                    <h4 className="font-serif font-semibold text-[var(--color-primary)]">{w.menu_item?.name}</h4>
                    <p className="text-xs text-[var(--color-muted)]">From ₹{w.menu_item?.regular_price}</p>
                  </div>
                </BrandCard>
              </Link>
            ))}
          </div>
        )
      )}

      {tab === 'tickets' && (
        tickets.length === 0 ? (
          <EmptyState title="No support tickets" description="Need help with an order? Open any order detail page and tap Need Help." />
        ) : (
          <div className="space-y-3">
            {tickets.map((t: any) => (
              <BrandCard key={t.id} className="p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-sm text-[var(--color-primary)]">{t.subject}</h4>
                  <StatusBadge status={t.status} />
                </div>
                <p className="text-xs text-[var(--color-muted)]">{t.description}</p>
                {t.admin_response && (
                  <p className="text-xs p-3 rounded-xl bg-[var(--color-bg)] text-[var(--color-primary)]">
                    <strong>Kitchen Response:</strong> {t.admin_response}
                  </p>
                )}
              </BrandCard>
            ))}
          </div>
        )
      )}

      <Modal open={addrModal} onClose={() => setAddrModal(false)} title="Save Delivery Address">
        <div className="space-y-3">
          <input value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} placeholder="Label (Home / Office)" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <input value={addrForm.street} onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })} placeholder="Door No, Street Address *" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input value={addrForm.locality} onChange={(e) => setAddrForm({ ...addrForm, locality: e.target.value })} placeholder="Locality" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <input value={addrForm.postal_code} maxLength={6} onChange={(e) => setAddrForm({ ...addrForm, postal_code: e.target.value.replace(/\D/g, '') })} placeholder="Pincode" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          </div>
          <PillButton className="w-full" onClick={() => addAddress.mutate()} disabled={addAddress.isPending}>Save Address</PillButton>
        </div>
      </Modal>
    </div>
  );
}
