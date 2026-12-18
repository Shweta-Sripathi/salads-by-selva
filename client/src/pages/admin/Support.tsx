import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, StatusBadge, Modal, EmptyState } from '../../components/ui/BrandPrimitives';

export default function AdminSupport() {
  const qc = useQueryClient();
  const [activeTicket, setActiveTicket] = useState<any>(null);
  const [response, setResponse] = useState('');
  const [status, setStatus] = useState('RESOLVED');

  const { data: tickets = [] } = useQuery({
    queryKey: ['admin-tickets'],
    queryFn: async () => (await api.get('/support')).data.data,
  });

  const updateTicket = useMutation({
    mutationFn: async () => (await api.put(`/support/${activeTicket.id}`, { status, admin_response: response })).data,
    onSuccess: () => {
      toast.success('Ticket updated & customer notified!');
      setActiveTicket(null);
      qc.invalidateQueries({ queryKey: ['admin-tickets'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Support Tickets</h1>
        <p className="text-sm text-[var(--color-muted)]">Respond to order issues and quality feedback</p>
      </div>

      {tickets.length === 0 ? (
        <EmptyState title="Inbox zero!" description="No customer support tickets open right now." />
      ) : (
        <div className="space-y-3">
          {tickets.map((t: any) => (
            <BrandCard key={t.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-[var(--color-primary)]">{t.subject}</span>
                  <StatusBadge status={t.status} />
                </div>
                <p className="text-xs text-[var(--color-muted)]">{t.customer?.name} · {t.category} {t.order?.order_number ? `· ${t.order.order_number}` : ''}</p>
                <p className="text-xs pt-1">{t.description}</p>
              </div>
              <PillButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  setActiveTicket(t);
                  setResponse(t.admin_response || '');
                  setStatus('RESOLVED');
                }}
              >
                Respond
              </PillButton>
            </BrandCard>
          ))}
        </div>
      )}

      <Modal open={Boolean(activeTicket)} onClose={() => setActiveTicket(null)} title={activeTicket?.subject || 'Respond'}>
        <div className="space-y-3">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-4 py-2.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm">
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
          <textarea rows={4} value={response} onChange={(e) => setResponse(e.target.value)} placeholder="Reply to customer..." className="w-full p-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm" />
          <PillButton className="w-full" onClick={() => updateTicket.mutate()}>Send Response</PillButton>
        </div>
      </Modal>
    </div>
  );
}
