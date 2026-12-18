import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, ArrowDownToLine, Trash, History, AlertTriangle, Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, Modal, EmptyState } from '../../components/ui/BrandPrimitives';

export default function Inventory() {
  const qc = useQueryClient();
  const [filterLow, setFilterLow] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [purchaseItem, setPurchaseItem] = useState<any>(null);
  const [wasteItem, setWasteItem] = useState<any>(null);
  const [historyItem, setHistoryItem] = useState<any>(null);

  const [newForm, setNewForm] = useState({ item_name: '', category: 'Vegetables', quantity: 5, unit: 'kg', cost_per_unit: 80, supplier: '', min_stock_level: 2, expiry_date: '' });
  const [purchaseForm, setPurchaseForm] = useState({ quantity: 5, unit_cost: 0, supplier: '', expiry_date: '' });
  const [wasteForm, setWasteForm] = useState({ quantity: 0.5, reason: 'SPOILAGE', notes: '' });

  const { data: items = [] } = useQuery({
    queryKey: ['chef-inventory', filterLow],
    queryFn: async () => (await api.get('/inventory', { params: filterLow ? { lowStock: 'true' } : {} })).data.data,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['inv-categories'],
    queryFn: async () => (await api.get('/inventory/categories')).data.data,
  });

  const { data: txHistory = [] } = useQuery({
    queryKey: ['inv-tx', historyItem?.id],
    queryFn: async () => (await api.get(`/inventory/${historyItem.id}/transactions`)).data.data,
    enabled: Boolean(historyItem?.id),
  });

  const addMutation = useMutation({
    mutationFn: async () => (await api.post('/inventory', { ...newForm, expiry_date: newForm.expiry_date || null })).data,
    onSuccess: () => {
      toast.success('Ingredient added!');
      setAddOpen(false);
      qc.invalidateQueries({ queryKey: ['chef-inventory'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Add failed'),
  });

  const purchaseMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/inventory/${purchaseItem.id}/purchase`, { ...purchaseForm, expiry_date: purchaseForm.expiry_date || null })).data,
    onSuccess: (res) => {
      toast.success(res.message);
      setPurchaseItem(null);
      qc.invalidateQueries({ queryKey: ['chef-inventory'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Purchase failed'),
  });

  const wasteMutation = useMutation({
    mutationFn: async () => (await api.post(`/inventory/${wasteItem.id}/waste`, wasteForm)).data,
    onSuccess: (res) => {
      toast.success(res.message);
      setWasteItem(null);
      qc.invalidateQueries({ queryKey: ['chef-inventory'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Waste log failed'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Inventory &amp; Stock Ledger</h1>
          <p className="text-sm text-[var(--color-muted)]">Track stock, expiry dates, purchases, kitchen waste &amp; auto-deductions</p>
        </div>
        <div className="flex gap-2">
          <PillButton size="sm" variant={filterLow ? 'rose' : 'secondary'} onClick={() => setFilterLow(!filterLow)}>
            <AlertTriangle className="w-3.5 h-3.5" /> {filterLow ? 'Showing Low Stock' : 'Low Stock Only'}
          </PillButton>
          <PillButton size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="w-4 h-4" /> Add Item
          </PillButton>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState title="No inventory items found" description="Add vegetables, fruits, paneer, and eco-bowls to start auto-deduction." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item: any) => (
            <BrandCard
              key={item.id}
              className={`p-5 space-y-3 ${item.is_low_stock ? 'border-rose-400 ring-1 ring-rose-300/60' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-accent-ink)]">{item.category}</span>
                  <h3 className="font-serif text-lg font-semibold text-[var(--color-primary)]">{item.item_name}</h3>
                  <p className="text-xs text-[var(--color-muted)]">₹{item.cost_per_unit}/{item.unit} · {item.supplier || 'Local market'}</p>
                </div>
                <div className="text-right">
                  <p className={`font-serif text-2xl font-bold ${item.is_low_stock ? 'text-rose-600' : 'text-[var(--color-primary)]'}`}>
                    {item.quantity} <span className="text-xs font-sans font-normal">{item.unit}</span>
                  </p>
                  <p className="text-[10px] text-[var(--color-muted)]">Min {item.min_stock_level} {item.unit}</p>
                </div>
              </div>

              {item.expiry_date && (
                <p className={`text-xs flex items-center gap-1 ${item.is_expiring_soon ? 'text-rose-600 font-semibold' : 'text-[var(--color-muted)]'}`}>
                  <Calendar className="w-3.5 h-3.5" /> Best before: {item.expiry_date}
                </p>
              )}

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--color-border)]">
                <PillButton
                  size="sm"
                  onClick={() => {
                    setPurchaseItem(item);
                    setPurchaseForm({ quantity: 5, unit_cost: Number(item.cost_per_unit), supplier: item.supplier || '', expiry_date: '' });
                  }}
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" /> Buy
                </PillButton>
                <PillButton size="sm" variant="secondary" onClick={() => setWasteItem(item)}>
                  <Trash className="w-3.5 h-3.5" /> Waste
                </PillButton>
                <PillButton size="sm" variant="ghost" onClick={() => setHistoryItem(item)}>
                  <History className="w-3.5 h-3.5" /> Log
                </PillButton>
              </div>
            </BrandCard>
          ))}
        </div>
      )}

      {/* Add Inventory Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Inventory Ingredient">
        <div className="space-y-3">
          <input value={newForm.item_name} onChange={(e) => setNewForm({ ...newForm, item_name: e.target.value })} placeholder="Item Name *" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={newForm.category} onChange={(e) => setNewForm({ ...newForm, category: e.target.value })} className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm">
              {(categories.length > 0 ? categories.map((c: any) => c.name) : ['Vegetables', 'Fruits', 'Proteins', 'Packaging', 'Liquids & Dressings']).map((name: string) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <select value={newForm.unit} onChange={(e) => setNewForm({ ...newForm, unit: e.target.value })} className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm">
              {['kg', 'g', 'L', 'ml', 'pcs', 'dozen', 'pack'].map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            <input type="number" value={newForm.quantity} onChange={(e) => setNewForm({ ...newForm, quantity: Number(e.target.value) })} placeholder="Opening Qty" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <input type="number" value={newForm.cost_per_unit} onChange={(e) => setNewForm({ ...newForm, cost_per_unit: Number(e.target.value) })} placeholder="Cost / Unit (₹)" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <input type="number" value={newForm.min_stock_level} onChange={(e) => setNewForm({ ...newForm, min_stock_level: Number(e.target.value) })} placeholder="Min Stock Alert" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <input type="date" value={newForm.expiry_date} onChange={(e) => setNewForm({ ...newForm, expiry_date: e.target.value })} className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          </div>
          <input value={newForm.supplier} onChange={(e) => setNewForm({ ...newForm, supplier: e.target.value })} placeholder="Supplier Name" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <PillButton className="w-full" onClick={() => addMutation.mutate()}>Save Ingredient</PillButton>
        </div>
      </Modal>

      {/* Record Purchase Modal */}
      <Modal open={Boolean(purchaseItem)} onClose={() => setPurchaseItem(null)} title={`Record Purchase — ${purchaseItem?.item_name || ''}`}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-[var(--color-muted)]">Qty ({purchaseItem?.unit})</label>
              <input type="number" step="0.1" value={purchaseForm.quantity} onChange={(e) => setPurchaseForm({ ...purchaseForm, quantity: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            </div>
            <div>
              <label className="text-xs text-[var(--color-muted)]">Cost per {purchaseItem?.unit} (₹)</label>
              <input type="number" value={purchaseForm.unit_cost} onChange={(e) => setPurchaseForm({ ...purchaseForm, unit_cost: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            </div>
          </div>
          <input value={purchaseForm.supplier} onChange={(e) => setPurchaseForm({ ...purchaseForm, supplier: e.target.value })} placeholder="Supplier" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <div>
            <label className="text-xs text-[var(--color-muted)]">New Expiry / Best-Before Date (optional)</label>
            <input type="date" value={purchaseForm.expiry_date} onChange={(e) => setPurchaseForm({ ...purchaseForm, expiry_date: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          </div>
          <PillButton className="w-full" onClick={() => purchaseMutation.mutate()}>Add Stock &amp; Log Purchase</PillButton>
        </div>
      </Modal>

      {/* Record Waste Modal */}
      <Modal open={Boolean(wasteItem)} onClose={() => setWasteItem(null)} title={`Record Waste — ${wasteItem?.item_name || ''}`}>
        <div className="space-y-3">
          <input type="number" step="0.1" value={wasteForm.quantity} onChange={(e) => setWasteForm({ ...wasteForm, quantity: Number(e.target.value) })} placeholder={`Wasted Qty (${wasteItem?.unit})`} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <select value={wasteForm.reason} onChange={(e) => setWasteForm({ ...wasteForm, reason: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm">
            <option value="SPOILAGE">Spoilage</option>
            <option value="OVER_PREP">Over-Prep</option>
            <option value="TRIM">Prep Trim</option>
            <option value="EXPIRED">Expired</option>
            <option value="DAMAGED">Damaged</option>
          </select>
          <input value={wasteForm.notes} onChange={(e) => setWasteForm({ ...wasteForm, notes: e.target.value })} placeholder="Notes" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <PillButton variant="danger" className="w-full" onClick={() => wasteMutation.mutate()}>Log Waste &amp; Deduct</PillButton>
        </div>
      </Modal>

      {/* Stock Ledger History Modal */}
      <Modal open={Boolean(historyItem)} onClose={() => setHistoryItem(null)} title={`Stock Ledger — ${historyItem?.item_name || ''}`} maxWidth="max-w-xl">
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {txHistory.length === 0 ? (
            <p className="text-xs text-[var(--color-muted)]">No transactions recorded yet.</p>
          ) : (
            txHistory.map((tx: any) => (
              <div key={tx.id} className="p-3 rounded-2xl bg-[var(--color-bg)] flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-[var(--color-primary)]">{tx.tx_type.replace(/_/g, ' ')}</p>
                  <p className="text-[var(--color-muted)]">{tx.note}</p>
                </div>
                <div className="text-right">
                  <p className={`font-bold ${Number(tx.quantity_delta) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {Number(tx.quantity_delta) >= 0 ? '+' : ''}{tx.quantity_delta}
                  </p>
                  <p className="text-[10px] text-[var(--color-muted)]">Bal: {tx.balance_after}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
