import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, Trash2, Upload, FolderPlus, FileSpreadsheet } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, Modal, EmptyState } from '../../components/ui/BrandPrimitives';

const EMPTY_ITEM = {
  id: '',
  name: '',
  category_id: '',
  tagline: '',
  description: '',
  image_url: '',
  regular_price: 149,
  regular_serving_size: '300g',
  has_large_size: true,
  large_price: 219,
  large_serving_size: '450g',
  large_recipe_multiplier: 1.5,
  calories: 250,
  protein: 12,
  carbs: 30,
  fats: 6,
  fiber: 6,
  tagsText: 'Vegetarian, High-Protein',
  is_available: true,
};

export default function MenuManage() {
  const qc = useQueryClient();
  const [itemModal, setItemModal] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [csvModal, setCsvModal] = useState(false);
  const [form, setForm] = useState<any>(EMPTY_ITEM);
  const [catForm, setCatForm] = useState({ name: '', tagline: '', icon: '🥗', display_order: 0 });
  const [uploadingImg, setUploadingImg] = useState(false);
  const [csvText, setCsvText] = useState('name,category,regular_price,regular_serving_size,large_price,large_serving_size,tagline,tags\nSprouts Power Bowl,Veg Salads,159,300g,229,450g,Crunchy & protein-rich,Vegan|High-Protein');

  const { data: categories = [] } = useQuery({
    queryKey: ['chef-categories'],
    queryFn: async () => (await api.get('/menu/categories/all')).data.data,
  });

  const { data: items = [] } = useQuery({
    queryKey: ['chef-menu-items'],
    queryFn: async () => (await api.get('/menu/items/all')).data.data,
  });

  const saveCategory = useMutation({
    mutationFn: async () => (await api.post('/menu/categories', catForm)).data,
    onSuccess: () => {
      toast.success('Category created!');
      setCatModal(false);
      setCatForm({ name: '', tagline: '', icon: '🥗', display_order: categories.length + 1 });
      qc.invalidateQueries({ queryKey: ['chef-categories'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed'),
  });

  const deleteCategory = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/menu/categories/${id}`)).data,
    onSuccess: () => {
      toast.success('Category deleted');
      qc.invalidateQueries({ queryKey: ['chef-categories'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Category still has menu items'),
  });

  const handleImageUpload = async (file?: File) => {
    if (!file) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const { data } = await api.post('/menu/upload-image', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm((prev: any) => ({ ...prev, image_url: data.data.url }));
      toast.success(`Image uploaded (${data.data.provider})!`);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Image upload failed');
    } finally {
      setUploadingImg(false);
    }
  };

  const saveItem = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        category_id: form.category_id,
        tagline: form.tagline,
        description: form.description,
        image_url: form.image_url,
        regular_price: Number(form.regular_price),
        regular_serving_size: form.regular_serving_size,
        has_large_size: Boolean(form.has_large_size),
        large_price: form.has_large_size ? Number(form.large_price) : null,
        large_serving_size: form.has_large_size ? form.large_serving_size : null,
        large_recipe_multiplier: Number(form.large_recipe_multiplier || 1.5),
        nutrition_info: {
          calories: Number(form.calories || 0),
          protein: Number(form.protein || 0),
          carbs: Number(form.carbs || 0),
          fats: Number(form.fats || 0),
          fiber: Number(form.fiber || 0),
        },
        tags: String(form.tagsText || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        is_available: Boolean(form.is_available),
      };
      if (form.id) return (await api.put(`/menu/items/${form.id}`, payload)).data;
      return (await api.post('/menu/items', payload)).data;
    },
    onSuccess: () => {
      toast.success(form.id ? 'Dish updated!' : 'Dish added to menu!');
      setItemModal(false);
      setForm(EMPTY_ITEM);
      qc.invalidateQueries({ queryKey: ['chef-menu-items'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Could not save dish'),
  });

  const toggleAvailability = useMutation({
    mutationFn: async (item: any) => (await api.put(`/menu/items/${item.id}`, { is_available: !item.is_available })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chef-menu-items'] }),
  });

  const deleteItem = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/menu/items/${id}`)).data,
    onSuccess: () => {
      toast.success('Dish removed');
      qc.invalidateQueries({ queryKey: ['chef-menu-items'] });
    },
  });

  const handleBulkCsv = async () => {
    const lines = csvText.trim().split('\n').filter(Boolean);
    if (lines.length < 2) return toast.error('Add a header row + at least 1 data row');
    const headers = lines[0].split(',').map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const vals = line.split(',');
      const obj: any = {};
      headers.forEach((h, i) => (obj[h] = vals[i]?.trim() || ''));
      return obj;
    });
    try {
      const { data } = await api.post('/menu/bulk-import', { rows });
      toast.success(`Imported ${data.count} item(s)!`);
      setCsvModal(false);
      qc.invalidateQueries({ queryKey: ['chef-menu-items'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Import failed');
    }
  };

  const openEdit = (item: any) => {
    setForm({
      id: item.id,
      name: item.name,
      category_id: item.category_id,
      tagline: item.tagline || '',
      description: item.description || '',
      image_url: item.image_url || '',
      regular_price: item.regular_price,
      regular_serving_size: item.regular_serving_size || '300g',
      has_large_size: Boolean(item.has_large_size),
      large_price: item.large_price || 219,
      large_serving_size: item.large_serving_size || '450g',
      large_recipe_multiplier: item.large_recipe_multiplier || 1.5,
      calories: item.nutrition_info?.calories || 0,
      protein: item.nutrition_info?.protein || 0,
      carbs: item.nutrition_info?.carbs || 0,
      fats: item.nutrition_info?.fats || 0,
      fiber: item.nutrition_info?.fiber || 0,
      tagsText: (item.tags || []).join(', '),
      is_available: item.is_available,
    });
    setItemModal(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Menu &amp; Portion Sizes</h1>
          <p className="text-sm text-[var(--color-muted)]">
            Create categories, upload bowl photos, and configure Regular + optional Large rates
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PillButton size="sm" variant="secondary" onClick={() => setCatModal(true)}>
            <FolderPlus className="w-4 h-4" /> New Category
          </PillButton>
          <PillButton size="sm" variant="secondary" onClick={() => setCsvModal(true)}>
            <FileSpreadsheet className="w-4 h-4" /> Bulk CSV
          </PillButton>
          <PillButton
            size="sm"
            onClick={() => {
              setForm({ ...EMPTY_ITEM, category_id: categories[0]?.id || '' });
              setItemModal(true);
            }}
          >
            <Plus className="w-4 h-4" /> Add Dish / Drink
          </PillButton>
        </div>
      </div>

      {/* Categories Strip */}
      <BrandCard className="p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)] mb-3">
          Categories ({categories.length})
        </p>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat: any) => (
            <div
              key={cat.id}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-medium"
            >
              <span>{cat.icon} {cat.name}</span>
              <button
                type="button"
                onClick={() => deleteCategory.mutate(cat.id)}
                title="Delete category"
                className="text-[var(--color-muted)] hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </BrandCard>

      {/* Menu Cards */}
      {items.length === 0 ? (
        <EmptyState title="No menu items yet" description="Add your first salad bowl or detox drink with Regular & Large pricing." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item: any) => (
            <BrandCard key={item.id} className="overflow-hidden flex flex-col">
              <div className="relative h-40 bg-[var(--color-bg-deep)]">
                <img src={item.image_url || '/logo.jpg'} alt={item.name} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => toggleAvailability.mutate(item)}
                  className={`absolute top-3 right-3 px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                    item.is_available ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                  }`}
                >
                  {item.is_available ? 'Available' : 'Paused'}
                </button>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <p className="text-[11px] text-[var(--color-accent-ink)] font-semibold">{item.category?.icon} {item.category?.name}</p>
                  <h3 className="font-serif text-lg font-semibold text-[var(--color-primary)]">{item.name}</h3>
                  <div className="flex flex-wrap gap-2 mt-2 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-full bg-[var(--color-bg)] text-[var(--color-primary)]">
                      Regular ({item.regular_serving_size}): ₹{item.regular_price}
                    </span>
                    {item.has_large_size && item.large_price && (
                      <span className="px-2.5 py-1 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
                        Large ({item.large_serving_size}): ₹{item.large_price}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 pt-2 border-t border-[var(--color-border)]">
                  <PillButton size="sm" variant="secondary" className="flex-1" onClick={() => openEdit(item)}>
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </PillButton>
                  <PillButton size="sm" variant="danger" onClick={() => deleteItem.mutate(item.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </PillButton>
                </div>
              </div>
            </BrandCard>
          ))}
        </div>
      )}

      {/* Add / Edit Menu Item Modal (Supports Regular Only OR Both Regular & Large + Direct Image Upload) */}
      <Modal open={itemModal} onClose={() => setItemModal(false)} title={form.id ? 'Edit Food / Drink Item' : 'Add Food / Drink Item'} maxWidth="max-w-2xl">
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Item Name (e.g. Rajma Salad) *" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm">
              <option value="">Select Category *</option>
              {categories.map((c: any) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
            <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} placeholder="Short Tagline (e.g. Protein-packed & hearty)" className="sm:col-span-2 px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="sm:col-span-2 px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          </div>

          {/* Direct Image Upload (Supabase Storage — zero Cloudinary!) */}
          <div className="p-4 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] flex flex-wrap items-center gap-4">
            <img src={form.image_url || '/logo.jpg'} alt="Preview" className="w-16 h-16 rounded-2xl object-cover border border-[var(--color-border)]" />
            <div className="flex-1 min-w-44 space-y-2">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-contrast)] text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {uploadingImg ? 'Uploading...' : 'Upload Food Photo'}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e.target.files?.[0])} />
              </label>
              <input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="Or paste image URL" className="w-full px-3 py-1.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs" />
            </div>
          </div>

          {/* Regular & Optional Large Size Pricing */}
          <div className="p-4 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary)]">Portion Size &amp; Rates (₹)</span>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.has_large_size)}
                  onChange={(e) => setForm({ ...form, has_large_size: e.target.checked })}
                  className="rounded"
                />
                Offer Large Size too?
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[var(--color-muted)] mb-1">Regular Rate (₹) *</label>
                <input type="number" value={form.regular_price} onChange={(e) => setForm({ ...form, regular_price: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-sm" />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--color-muted)] mb-1">Regular Serving (e.g. 300g / 250ml)</label>
                <input value={form.regular_serving_size} onChange={(e) => setForm({ ...form, regular_serving_size: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-sm" />
              </div>

              {form.has_large_size && (
                <>
                  <div>
                    <label className="block text-[11px] text-[var(--color-accent-ink)] font-medium mb-1">Large Rate (₹) *</label>
                    <input type="number" value={form.large_price} onChange={(e) => setForm({ ...form, large_price: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-accent)]/50 text-sm" />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--color-accent-ink)] font-medium mb-1">Large Serving (e.g. 450g / 400ml)</label>
                    <input value={form.large_serving_size} onChange={(e) => setForm({ ...form, large_serving_size: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-accent)]/50 text-sm" />
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div><label className="text-[10px] text-[var(--color-muted)]">Calories</label><input type="number" value={form.calories} onChange={(e) => setForm({ ...form, calories: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs" /></div>
            <div><label className="text-[10px] text-[var(--color-muted)]">Protein (g)</label><input type="number" value={form.protein} onChange={(e) => setForm({ ...form, protein: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs" /></div>
            <div><label className="text-[10px] text-[var(--color-muted)]">Carbs (g)</label><input type="number" value={form.carbs} onChange={(e) => setForm({ ...form, carbs: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs" /></div>
            <div><label className="text-[10px] text-[var(--color-muted)]">Fibre (g)</label><input type="number" value={form.fiber} onChange={(e) => setForm({ ...form, fiber: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs" /></div>
          </div>

          <input value={form.tagsText} onChange={(e) => setForm({ ...form, tagsText: e.target.value })} placeholder="Tags (comma-separated: Vegan, High-Protein, Bestseller)" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs" />

          <PillButton className="w-full" size="lg" onClick={() => saveItem.mutate()} disabled={saveItem.isPending}>
            {saveItem.isPending ? 'Saving...' : form.id ? 'Save Changes' : 'Add to Live Menu'}
          </PillButton>
        </div>
      </Modal>

      {/* New Category Modal */}
      <Modal open={catModal} onClose={() => setCatModal(false)} title="Create Menu Category">
        <div className="space-y-3">
          <input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} placeholder="Category Name (e.g. Millet Bowls)" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <input value={catForm.tagline} onChange={(e) => setCatForm({ ...catForm, tagline: e.target.value })} placeholder="Sub-header tagline (e.g. Wholesome & traditional)" className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input value={catForm.icon} onChange={(e) => setCatForm({ ...catForm, icon: e.target.value })} placeholder="Emoji icon (🥗)" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
            <input type="number" value={catForm.display_order} onChange={(e) => setCatForm({ ...catForm, display_order: Number(e.target.value) })} placeholder="Sort order" className="px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          </div>
          <PillButton className="w-full" onClick={() => saveCategory.mutate()} disabled={saveCategory.isPending}>Create Category</PillButton>
        </div>
      </Modal>

      {/* Bulk CSV Import Modal */}
      <Modal open={csvModal} onClose={() => setCsvModal(false)} title="Bulk CSV Menu Import" maxWidth="max-w-2xl">
        <div className="space-y-3">
          <p className="text-xs text-[var(--color-muted)]">Paste CSV rows with columns: <code>name,category,regular_price,regular_serving_size,large_price,large_serving_size,tagline,tags</code></p>
          <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full p-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] font-mono text-xs" />
          <PillButton className="w-full" onClick={handleBulkCsv}>Import Menu Rows</PillButton>
        </div>
      </Modal>
    </div>
  );
}
