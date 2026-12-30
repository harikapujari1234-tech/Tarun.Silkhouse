import { useState, useEffect } from 'react';
import { get, post } from '@/lib/api';
import { PageHead, Box, Field } from './kit';

type Result = { title: string; accepted: number; failed: number; expired: number; at: string };
type Audience = { ready: boolean; devices: { email: string | null; platform: string; at: string }[]; last?: Result };
const outcome = (r: Result) => r.accepted + ' accepted by Firebase · ' + r.failed + ' failed · ' + r.expired + ' expired devices removed';
export default function Notifications() {
  const [data, setData] = useState<Audience>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [path, setPath] = useState('/shop');
  const [failed, fail] = useState(false);
  async function load() {
    fail(false);
    try { setData(await get<Audience>('/admin/notifications')); }
    catch { fail(true); }
  }
  useEffect(() => { void load(); }, []);
  async function send(test: boolean) {
    if (!data || busy || !title.trim() || !body.trim()) return;
    if (!test && !confirm('Send “' + title + '” to ALL ' + data.devices.length + ' installed app device(s) (both guests and signed-in users)?')) return;
    setBusy(true);
    setStatus('Sending…');
    try {
      const result = await post<Result>('/admin/notifications', { title, body, path, test });
      setStatus((test ? 'Test · ' : 'Broadcast · ') + outcome(result));
      await load();
    } catch (e) { setStatus((e as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="max-w-3xl space-y-5">
    <PageHead title="App notifications" sub={failed ? 'Devices unavailable' : data ? data.devices.length + ' installed app devices with alerts enabled' : 'Loading devices…'}/>
    {failed && <p role="alert">Could not refresh subscriptions. <button className="underline" onClick={load}>Retry</button></p>}
    <p role="status" className="font-medium">{status}</p>
    {data && !data.ready && <Box><b>Finish Firebase setup</b>
      <p>Check Firebase Admin, the web app ID and API key. Add FIREBASE_MESSAGING_SENDER_ID and FIREBASE_VAPID_PUBLIC_KEY in Hostinger, then redeploy.</p></Box>}
    <Box><div className="grid gap-4">
      <Field label="Notification title"><input className="field" maxLength={65} value={title} onChange={e=>setTitle(e.target.value)} placeholder="New Kanchipattu arrivals"/></Field>
      <Field label="Message"><textarea className="field" maxLength={180} rows={3} value={body} onChange={e=>setBody(e.target.value)} placeholder="Explore this week’s silk sarees."/></Field>
      <Field label="Open on tap"><input className="field" value={path} onChange={e=>setPath(e.target.value)} /></Field>
      <p className="text-sm text-muted">Use /, /shop, /track, /collections/handle or /products/slug.</p>
      <div className="flex items-start gap-3 rounded-2xl border border-line bg-paper p-4">
        <img src="/icons/icon-192.png" className="h-11 w-11 rounded-xl" alt=""/>
        <div className="min-w-0 break-words"><small>Tarun Silk House · Preview</small><p className="font-semibold">{title || 'Your title'}</p><p>{body || 'Your message'}</p></div>
      </div>
      <p className="text-sm">For a test, sign in with your admin email in the installed app and enable alerts. Tests go only to devices linked to your email.</p>
      <fieldset disabled={busy || failed || !data?.ready || !title.trim() || !body.trim()} className="flex flex-wrap gap-3 disabled:opacity-50">
        <button className="btn-ghost px-5" onClick={()=>send(true)}>Send test</button>
        <button className="btn-primary px-5" disabled={!data?.devices.length} onClick={()=>send(false)}>Send to all app users ({data?.devices.length ?? 0})</button>
      </fieldset>
      {data?.last && <p>Last broadcast · {data.last.title} · {new Date(data.last.at).toLocaleString('en-IN')} · {outcome(data.last)}</p>}
    </div></Box>
    <Box><h2 className="font-serif text-2xl">Installed app devices ({data?.devices.length ?? 0})</h2>
      <p className="my-3 text-sm text-muted">Includes every device that installed the app and tapped Allow on notifications — both guests and signed-in customers (separate from email newsletter subscribers). Browsers require that one Allow tap before any site can deliver push alerts. Firebase acceptance does not confirm final delivery.</p>
      {data && <p className="mb-3 text-sm font-medium">{data.devices.filter(d=>d.email).length} signed-in · {data.devices.filter(d=>!d.email).length} guest devices</p>}
      {data?.devices.map((d,i)=><div key={i} className="flex flex-wrap justify-between gap-2 border-t py-3 text-sm"><span className="break-all">{d.email || 'Guest'}</span><span>{d.platform} · {new Date(d.at).toLocaleDateString('en-IN')}</span></div>)}
    </Box>
  </div>;
}
