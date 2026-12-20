import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get } from '@/lib/api';
import { useBag, type BagItem } from '@/store';
import { inr } from '@/lib/format';
export default function SharedBag() {
  const [items, set] = useState<BagItem[]>([]),
    [error, E] = useState(''),
    nav = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(location.search).getAll('item');
    if (!params.length || params.length > 30) return E('Invalid order link.');
    Promise.all(
      params.map(async (value) => {
        const [slug, id] = value.split(':');
        const { product: p } = await get<{
          product: {
            id: string;
            slug: string;
            price: number;
            name: string;
            images: { url: string }[];
            colours: { id: string; name: string; priceDelta: number; inStock: boolean }[];
          };
        }>('/inventory/' + encodeURIComponent(slug));
        const c = p.colours.find((c) => c.id === id && c.inStock);
        if (!c) throw Error(p.name + ' is unavailable.');
        return {
          key: id,
          productId: p.id,
          slug: p.slug,
          name: p.name,
          price: p.price + c.priceDelta,
          colourId: id,
          colourName: c.name,
          qty: 1,
          image: p.images[0]?.url ?? null,
        };
      }),
    )
      .then(set)
      .catch((e) => E(e.message));
  }, []);
  return (
    <section className="mx-auto max-w-xl p-6">
      <h1 className="font-serif text-4xl">Your selection</h1>
      {error ||
        (!items.length
          ? 'Checking stock…'
          : items.map((i) => (
              <div key={i.key} className="my-4 flex items-center gap-4 border-b py-2">
                {i.image && <img className="w-20" src={i.image} alt="" />}
                {i.name} · {i.colourName} · {inr(i.price)}
              </div>
            )))}
      <button
        className="btn-primary px-5"
        disabled={!items.length}
        onClick={() => {
          const b = useBag.getState();
          items.forEach(({ key, ...i }) => b.add(i));
          b.setOpen(false);
          nav('/checkout');
        }}
      >
        Add to bag and review order
      </button>
    </section>
  );
}
