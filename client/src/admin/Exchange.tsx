import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { get, put } from '@/lib/api';
import { dateIN } from '@/lib/format';
import { useUI } from '@/store';
import { Box, Field } from './kit';

const STAGES = ['Requested', 'Reviewing', 'Approved', 'Declined', 'Replacement sent', 'Refunded'];

type Claim = {
  stage?: string;
  notes?: string;
  reply?: string;
  video?: string;
  reason?: string;
  description?: string;
  requestedBy?: string;
  requestedAt?: string;
  updatedAt?: string;
};

export default function Exchange({ id }: { id: string }) {
  const toast = useUI((s) => s.toast);
  const [form, setForm] = useState({ stage: 'Requested', notes: '', reply: '', video: '' });
  const [meta, setMeta] = useState<Claim>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    get<Claim>(`/admin/orders/${id}/exchange`)
      .then((v) => {
        setMeta(v ?? {});
        setForm({
          stage: v?.stage || 'Requested',
          notes: v?.notes || '',
          reply: v?.reply || '',
          video: v?.video || '',
        });
      })
      .catch((e) => toast((e as Error).message, 'error'));
  }, [id, toast]);

  const save = async () => {
    setBusy(true);
    try {
      const r = await put<{ claim: Claim }>(`/admin/orders/${id}/exchange`, form);
      setMeta(r.claim ?? {});
      toast('Return / exchange claim saved');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box title="Return / Damage Exchange">
      {meta.requestedBy === 'customer' && (
        <div className="mb-4 rounded-xl bg-blush p-3 text-[13px]">
          <p className="font-semibold text-maroon">
            Customer requested{meta.requestedAt ? ` · ${dateIN(meta.requestedAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}
          </p>
          {meta.reason && <p className="mt-1"><strong>Reason:</strong> {meta.reason}</p>}
          {meta.description && <p className="mt-1 text-ink">{meta.description}</p>}
        </div>
      )}

      <div className="space-y-3">
        <Field label="Review stage">
          <select className="field" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Parcel-opening video link">
          <input
            type="url"
            className="field"
            placeholder="https://…"
            value={form.video}
            onChange={(e) => setForm({ ...form, video: e.target.value })}
          />
        </Field>
        {form.video.startsWith('https://') && (
          <a
            href={form.video}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[13px] text-maroon underline underline-offset-2"
          >
            Watch unboxing video <ExternalLink size={13} />
          </a>
        )}
        <Field label="Reply shown to customer (optional)">
          <textarea
            className="field"
            rows={2}
            placeholder="e.g. Approved! Replacement will dispatch tomorrow."
            value={form.reply}
            onChange={(e) => setForm({ ...form, reply: e.target.value })}
          />
        </Field>
        <Field label="Internal verification notes (private)">
          <textarea
            className="field"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </Field>
        <button type="button" className="btn-primary min-h-[40px] w-full" disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save claim'}
        </button>
      </div>
    </Box>
  );
}
