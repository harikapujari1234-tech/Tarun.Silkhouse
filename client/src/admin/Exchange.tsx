import { useState, useEffect } from 'react';
import { get, put } from '@/lib/api';
import { Box, Field } from './kit';
export default function Exchange({ id }: { id: string }) {
  const [form, F] = useState({ notes: '', video: '', stage: 'Requested' }),
    [msg, M] = useState('');
  useEffect(() => {
    get<typeof form>('/admin/orders/' + id + '/exchange')
      .then((v) => F({ notes: v.notes || '', video: v.video || '', stage: v.stage || 'Requested' }))
      .catch((e) => M(e.message));
  }, [id]);
  return (
    <Box title="Damage exchange">
      <Field label="Review stage">
        <select className="field" value={form.stage} onChange={(e) => F({ ...form, stage: e.target.value })}>
          {['Requested', 'Reviewing', 'Approved', 'Declined', 'Replacement sent'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field label="Private parcel-opening video link">
        <input
          type="url"
          className="field"
          value={form.video}
          onChange={(e) => F({ ...form, video: e.target.value })}
        />
      </Field>
      {form.video.startsWith('https://') && (
        <a href={form.video} target="_blank" rel="noreferrer">
          Review video
        </a>
      )}
      <Field label="Internal damage verification notes">
        <textarea className="field" value={form.notes} onChange={(e) => F({ ...form, notes: e.target.value })} />
      </Field>
      <button
        className="chip"
        onClick={() =>
          put('/admin/orders/' + id + '/exchange', form)
            .then(() => M('Saved · inventory unchanged'))
            .catch((e) => M(e.message))
        }
      >
        Save claim
      </button>{' '}
      {msg}
    </Box>
  );
}
