import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, EmptyState } from '../../components/ui/BrandPrimitives';

export default function AdminUsers() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const { data } = useQuery({
    queryKey: ['admin-users', search, roleFilter],
    queryFn: async () =>
      (await api.get('/admin/users', { params: { search: search || undefined, role: roleFilter || undefined } })).data,
  });

  const updateRole = useMutation({
    mutationFn: async ({ id, role, is_active }: { id: string; role?: string; is_active?: boolean }) =>
      (await api.put(`/admin/users/${id}/role`, { role, is_active })).data,
    onSuccess: () => {
      toast.success('User role/access updated!');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Update failed'),
  });

  const users = data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Users &amp; RBAC Roles</h1>
          <p className="text-sm text-[var(--color-muted)]">Manage Customer, Chef, and Admin privileges</p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name/email..." className="pl-9 pr-3 py-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-xs" />
          </div>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="px-3 py-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-xs">
            <option value="">All Roles</option>
            <option value="CUSTOMER">Customer</option>
            <option value="CHEF">Chef</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>
      </div>

      {users.length === 0 ? (
        <EmptyState title="No matching users" description="Adjust your search or role filter." />
      ) : (
        <div className="space-y-3">
          {users.map((u: any) => (
            <BrandCard key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-[var(--color-primary)]">{u.name}</p>
                <p className="text-xs text-[var(--color-muted)]">{u.email} {u.phone ? `· ${u.phone}` : ''}</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={u.role}
                  onChange={(e) => updateRole.mutate({ id: u.id, role: e.target.value })}
                  className="px-3 py-1.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-semibold"
                >
                  <option value="CUSTOMER">CUSTOMER</option>
                  <option value="CHEF">CHEF</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
                <button
                  type="button"
                  onClick={() => updateRole.mutate({ id: u.id, is_active: !u.is_active })}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {u.is_active ? 'Active' : 'Disabled'}
                </button>
              </div>
            </BrandCard>
          ))}
        </div>
      )}
    </div>
  );
}
