import { useState } from 'react';
import { ZipReader, BlobReader, BlobWriter, type FileEntry } from '@zip.js/zip.js';
import { uploadFiles } from './kit';
import { post } from '@/lib/api';
import type { Collection } from './Inventory';

export default function Importer({ cols, reload }: { cols: Collection[]; reload: () => Promise<void> }) {
  const [file, set] = useState<File>(),
    [groups, G] = useState<string[]>([]),
    [target, T] = useState(''),
    [message, M] = useState(''),
    [busy, B] = useState(false),
    [done, D] = useState<string[]>([]);
  async function process(zip: File, save: boolean) {
    B(true);
    M('Reading archive…');
    const reader = new ZipReader(new BlobReader(zip), { useWebWorkers: false, useCompressionStream: true });
    try {
      const map = new Map<string, FileEntry[]>(),
        seen = new Set<string>();
      let total = 0,
        duplicates = 0;
      for (const f of await reader.getEntries()) {
        if (
          f.directory ||
          !/[.](jpe?g|webp|png|heic|heif)$/i.test(f.filename) ||
          /(^|\/)(\.|__MACOSX)/.test(f.filename)
        )
          continue;
        const parts = f.filename.split('/'),
          folder = parts.slice(0, -1).join('/');
        if (!folder) throw Error('Put each saree inside its own named folder before zipping.');
        if (f.encrypted || f.uncompressedSize > 25 * 1024 ** 2 || (total += f.uncompressedSize) > 2 * 1024 ** 3)
          throw Error('Use an unencrypted archive under 2 GB with photos under 25 MB.');
        const signature = f.signature + '-' + f.uncompressedSize;
        if (seen.has(signature)) {
          duplicates++;
          continue;
        }
        seen.add(signature);
        map.set(folder, [...(map.get(folder) || []), f]);
      }
      if (!map.size || map.size > 500) throw Error('Choose 1–500 folders containing photos.');
      for (const [name, photos] of map)
        if (photos.length > 40 || name.split('/').pop()!.length < 2 || name.split('/').pop()!.length > 120)
          throw Error('Check ' + name + ' — use a 2–120 character folder name and up to 40 photos.');
      if (!save) {
        set(zip);
        G([...map].map(([name, a]) => name + ' · ' + a.length + ' photos'));
        M(map.size + ' hidden drafts · ' + seen.size + ' photos · ' + duplicates + ' repeated files skipped');
        return;
      }
      const col = cols.find((c) => c.id === target)!;
      for (const [folder, photos] of map) {
        if (done.includes(folder)) continue;
        const images = [];
        for (const f of photos.sort((a, b) => a.filename.localeCompare(b.filename, 'en', { numeric: true }))) {
          M(folder + ' · ' + (images.length + 1) + ' / ' + photos.length);
          const blob = await f.getData(new BlobWriter(), { checkSignature: true });
          const [image] = await uploadFiles([new File([blob], f.filename.split('/').pop()!)]);
          images.push({ url: image.url, tag: images.length ? 'DETAIL' : 'FLATLAY' });
        }
        await post('/admin/products', {
          name: folder.split('/').pop(),
          fabric: col.title.slice(0, 40),
          images,
          price: 4000,
          mrp: 6000,
          lengthInfo: 'Please confirm length and blouse details with the store.',
          blouseIncluded: false,
          isActive: false,
          collectionIds: [target],
          colours: [{ colourName: 'As shown', hex: '#dad2c4', stock: 5 }],
        });
        D((d) => [...d, folder]);
      }
      await reload();
    } catch (e) {
      M((e as Error).message);
    } finally {
      B(false);
      await reader.close();
    }
  }
  return (
    <fieldset className="card mb-4 p-4" disabled={busy}>
      <h2 className="text-2xl font-serif">Import saree folders</h2>
      <p>
        One folder per saree. Folder names become titles. Number photos in gallery order. Drafts start at ₹4,000,
        MRP ₹6,000 and stock 5. Check colours before publishing.
      </p>
      <div className="tools">
        <input
          type="file"
          accept=".zip"
          onChange={(e) => {
            const f = e.target.files?.[0];
            set(undefined);
            G([]);
            D([]);
            if (f) void process(f, false);
          }}
        />
        <select disabled={!!done.length} value={target} onChange={(e) => T(e.target.value)}>
          <option value="">Choose collection</option>
          {cols.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>
      <p role="status">
        {message} · {done.length} saved
      </p>
      <div className="max-h-40 overflow-auto">
        {groups.map((x) => (
          <div key={x}>{x}</div>
        ))}
      </div>
      <button
        disabled={!file || !target}
        className="btn-primary px-4"
        onClick={() => file && void process(file, true)}
      >
        Create hidden drafts
      </button>
    </fieldset>
  );
}
