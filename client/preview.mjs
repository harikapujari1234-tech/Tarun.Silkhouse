import fs from 'node:fs';
import { build } from 'esbuild';
const read = (p) => fs.readFileSync(p, 'utf8');
const seed = read('../server/src/lib/demo-seed.ts');
const extract = (a, b) => seed.slice(seed.indexOf(a), seed.indexOf(b, seed.indexOf(a)));
const data =
  extract('type Pattern', 'async function art') +
  extract('const P =', 'export async function seedDemo') +
  `
const covers={};
const products=SAREES.map((s,i)=>{
 const slug=SAMPLE_SLUGS[i], colours=s.colours.map((c,j)=>({...c,id:slug+j,inStock:c.stock>0,priceDelta:0}));
 const images=colours.flatMap(c=>['drape','pallu','detail'].map((v,k)=>({alt:s.name,tag:['MODEL','FLATLAY','DETAIL'][k],colourId:c.id,url:'data:image/svg+xml;base64,'+btoa(sareeSvg(c.hex,c.accent,s.pattern,v))})));
 covers[slug]=images[0].url;
 return {...s,id:slug,slug,colours,images,price:P(s.price),mrp:P(s.mrp),description:s.description.replace(/\\*\\*/g,'').split('\\n').map(x=>'<p>'+x+'</p>').join(''),handloomMark:s.handloom,isNew:i<6,soldOut:false,lowStock:null,lengthInfo:'5.5 m + 0.8 m blouse',blouseIncluded:true,falloPicoPrice:15000,stitchingPrice:99900,category:{name:s.fabric,slug:s.fabric.toLowerCase()}};
});
` +
  extract('const coverOf', 'for (const [i, c]') +
  extract('const pages:', 'for (const [slug, title') +
  extract('const home =', 'for (const [i, h]') +
  'const store={' +
  [
    ...read('../server/src/lib/settings.ts')
      .split('export const shipping')[0]
      .matchAll(/(\w+): z\.\w+\(\).default\((.*)\),/g),
  ]
    .map((m) => m[1] + ':' + m[2])
    .join(',') +
  '};';
const art = fs.readFileSync('public/boutique/storefront.webp').toString('base64');
const entry =
  data +
  'const reference="' +
  art +
  '";' +
  read('preview-data.ts') +
  read('src/main.tsx')
    .split('// Service worker')[0]
    .replaceAll('BrowserRouter', 'HashRouter')
    .replace("import './styles.css';", '');
const result = await build({
  stdin: { contents: entry, resolveDir: process.cwd() + '/src', loader: 'tsx' },
  tsconfig: 'tsconfig.json',
  jsx: 'automatic',
  loader: { '.css': 'empty' },
  define: {
    'import.meta.env.VITE_TEMPLATE_PREVIEW': '"true"',
    'process.env.NODE_ENV': '"production"',
    'import.meta.env.PROD': 'false',
  },
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
});
const css = fs
  .readdirSync('dist/assets')
  .filter((x) => x.endsWith('.css'))
  .map((x) => read('dist/assets/' + x))
  .join('');
const embedded = css
  .replaceAll('/boutique/storefront.webp', 'data:image/webp;base64,' + art)
  .replaceAll(
    '/boutique/collections.webp',
    'data:image/webp;base64,' + fs.readFileSync('public/boutique/collections.webp').toString('base64'),
  );
const html = read('index.html')
  .replace(/.*href="\/(icons|favicon|manifest).*\n/g, '')
  .replace(
    '<script src="/theme-init.js"></script>',
    () => '<style>' + embedded + '</style><script>' + read('public/theme-init.js') + '</script>',
  )
  .replace(
    /<script type="module".*script>/,
    () => '<script>' + result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>',
  );
fs.writeFileSync('TarunSilks.html', html);
