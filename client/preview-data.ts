// Keep the demonstration catalogue separate from the store database.
const sample = [
  ['Floral Printed Grey Saree', 'Cotton', 2000, 1499, 'Grey', ['office', 'everyday']],
  ['Classic Purple Cotton Saree', 'Cotton', 2000, 1500, 'Purple', ['office', 'everyday']],
  ['Peach Cotton Saree with Red Border', 'Cotton', 2000, 899, 'Peach', ['everyday', 'festive']],
  ['Royal Blue Silk Saree with Silver Zari', 'Silk', 5000, 2999, 'Blue', ['party', 'festive', 'wedding']],
  ['Pink Organza Saree', 'Organza', 5000, 3000, 'Pink', ['festive', 'wedding']],
  ['Mustard Olive Saree', 'Silk', 2100, 1850, 'Olive', ['office', 'party']],
  ['Jamdani Soft Organza Floral', 'Organza', 2100, 1900, 'Pink', ['party', 'wedding']],
  ['Soft Linen Cotton Handloom Saree', 'Linen', 1800, 1400, 'Green', ['office', 'everyday']],
];
products.splice(
  0,
  8,
  ...sample.map(([name, fabric, mrp, price, colour, occasions], i) => {
    const slug = 'sample-' + i,
      x = [59, 294, 529, 764][i % 4],
      y = i < 4 ? 1148 : 1551,
      h = [328, 293, 293, 328, 293, 328, 328, 328][i];
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="219" height="' +
      h +
      '" viewBox="' +
      x +
      ' ' +
      y +
      ' 219 ' +
      h +
      '"><image width="1042" height="2048" href="data:image/webp;base64,' +
      reference +
      '"/></svg>';
    const url = 'data:image/svg+xml;base64,' + btoa(svg);
    return {
      id: slug,
      slug,
      name,
      fabric,
      work: '',
      price: P(price),
      mrp: P(mrp),
      isNew: true,
      soldOut: false,
      lowStock: null,
      occasions,
      handloomMark: false,
      images: [{ url, alt: name, tag: 'MODEL', colourId: slug }],
      colours: [
        {
          id: slug,
          name: colour,
          hex: ['#aaa59f', '#724699', '#efa48c', '#154fa2', '#f9afcc', '#887032', '#d97277', '#283733'][i],
          family: colour.toLowerCase(),
          stock: 4,
          inStock: true,
          priceDelta: 0,
        },
      ],
      description: '<p>' + name + ' · Sample collection</p>',
      lengthInfo: '5.5 m',
      blouseIncluded: true,
      falloPicoPrice: 0,
      stitchingPrice: 0,
      category: { name: fabric, slug: fabric.toLowerCase() },
    };
  }),
);
// Only bundled by preview.mjs. No requests are sent to a store or payment service.
const facets = (values) =>
  Array.from(new Set(values), (value) => ({ value, count: values.filter((v) => v === value).length }));
const reply = (data) => new Response(JSON.stringify(data));
window.fetch = async (url, init) => {
  const { pathname, searchParams: q } = new URL(String(url), 'https://preview.invalid');
  const [, , route, key] = pathname.split('/');
  const find = (h) => collections.find((c) => c.handle === h);
  const term = (q.get('q') || '').toLowerCase();
  const matches = (p) =>
    (p.name + ' ' + p.fabric + ' ' + p.colours.map((c) => c.name).join(' ')).toLowerCase().includes(term);
  if (route === 'checkout' && key === 'quote') {
    const lines = JSON.parse(init.body).items.map((item) => {
      const p = products.find((p) => p.id === item.productId);
      return {
        ...item,
        slug: p.slug,
        name: p.name,
        colourName: p.colours[0].name,
        image: p.images[0].url,
        unitPrice: p.price,
        mrp: p.mrp,
        servicesFee: 0,
        lineTotal: item.qty * p.price,
        stock: 4,
      };
    });
    const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
    return reply({
      quote: {
        lines,
        subtotal,
        total: subtotal,
        discount: 0,
        shipping: 0,
        codFee: 0,
        giftWrap: 0,
        coupon: null,
        couponError: null,
        cod: { available: false },
        delivery: null,
        freeShippingAbove: 299900,
        problems: [],
      },
    });
  }
  if (route === 'reviews') return reply({ items: [] });
  if (route === 'bootstrap')
    return reply({
      store,
      shipping: { freeShippingAbove: 299900, giftWrapPrice: 9900 },
      cod: { enabled: false, fee: 0 },
      collections,
      categories: CATEGORIES.map((name) => ({ name, slug: name.toLowerCase(), kind: 'fabric' })),
      home: home.map((h, i) => ({ ...h, id: String(i) })),
      firebase: null,
      razorpayKeyId: null,
      devAuth: false,
    });
  if (route === 'collections') return reply({ collection: find(key) });
  if (route === 'pages') {
    const [slug, title, body] = pages.find((x) => x[0] === key) || [key, key.replaceAll('-', ' '), ''];
    return reply({ page: { slug, title, body } });
  }
  if (route === 'search')
    return reply({
      products: products.filter(matches).map((p) => ({ ...p, image: p.images[0].url })),
      collections: collections.filter((c) => c.title.toLowerCase().includes(term)),
    });
  if (route === 'facets')
    return reply({
      fabrics: facets(products.map((p) => p.fabric)),
      works: facets(products.map((p) => p.work)),
      colours: facets(products.flatMap((p) => p.colours.map((c) => c.family))),
      occasions: [...new Set(products.flatMap((p) => p.occasions))],
      price: { min: 0, max: 50000 },
    });
  if (route === 'products') {
    if (key === 'by-ids') return reply({ items: products.filter((p) => q.get('ids')?.split(',').includes(p.id)) });
    if (key)
      return reply({
        product: products.find((p) => p.slug === key),
        related: products.filter((p) => p.slug !== key).slice(0, 4),
        completeTheLook: [],
        reviews: [],
        rating: { avg: null, count: 0 },
      });
    const r = find(q.get('collection'))?.rules || {};
    const ok = (k, v) => !q.get(k) || q.get(k).split(',').includes(v);
    let items = products.filter(
      (p) =>
        (!q.get('sale') || p.price < p.mrp) &&
        matches(p) &&
        (!r.fabric || r.fabric.includes(p.fabric)) &&
        (!r.occasion || p.occasions.some((o) => r.occasion.includes(o))) &&
        (!r.maxPrice || p.price <= r.maxPrice) &&
        ok('fabric', p.fabric) &&
        ok('work', p.work) &&
        p.colours.some((c) => ok('colour', c.family)) &&
        p.occasions.some((o) => ok('occasion', o)) &&
        p.price >= Number(q.get('min')) * 100 &&
        p.price <= Number(q.get('max') || Infinity) * 100,
    );
    if (q.get('sort')?.startsWith('price'))
      items.sort((a, b) => (a.price - b.price) * (q.get('sort') === 'price-desc' ? -1 : 1));
    if (q.get('sort') === 'popular') items.reverse();
    return reply({ items: items.slice(0, Number(q.get('limit') || 12)), total: items.length, pages: 1, page: 1 });
  }
  return new Response(
    JSON.stringify({ error: { message: 'Preview only. Connect the store server to use this feature.' } }),
    { status: 503 },
  );
};
