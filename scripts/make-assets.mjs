/**
 * Generates favicon, PWA icons, the hero poster (fallback for the WebGL silk) and the default
 * share image from the Tarun Silkhouse logo. Re-run after you change the logo:
 *   node scripts/make-assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(path.resolve('server/package.json'));
const sharp = require('sharp');
const out = path.resolve('client/public');
fs.mkdirSync(path.join(out, 'icons'), { recursive: true });

// Use the monogram for small browser and install icons.
const source = path.join(out, 'tarun-silkhouse.webp');
const monogram = await sharp(source).extract({left:450,top:505,width:386,height:386}).png().toBuffer();
const favicon = await sharp(monogram).resize(96).png().toBuffer();
fs.writeFileSync(path.join(out,'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><image width="96" height="96" href="data:image/png;base64,${favicon.toString('base64')}"/></svg>`);
for (const [name,size,pad] of [['icon-192',192,6],['icon-512',512,16],['maskable-512',512,102],['apple-touch-icon',180,12]]) {
  await sharp(monogram).resize(size-2*pad).extend({top:pad,bottom:pad,left:pad,right:pad,background:'white'})
    .png().toFile(path.join(out,'icons',name+'.png'));
}
const lockup = await sharp(source).extract({left:398,top:499,width:490,height:560}).png().toBuffer();
await sharp({create:{width:1200,height:630,channels:3,background:'white'}})
  .composite([{input:lockup,gravity:'centre'}]).jpeg({quality:92}).toFile(path.join(out,'og-default.jpg'));
if (process.argv.includes('--brand-only')) process.exit(0);

// Hero poster: rippling maroon silk with a zari band — shown instantly and on devices that skip WebGL.
const W = 1920, H = 1080;
const folds = Array.from({ length: 14 }, (_, i) => {
  const x = -100 + i * 160;
  return `<path d="M${x} -50 C ${x + 120} 300, ${x - 80} 700, ${x + 60} ${H + 50}" stroke="url(#fold)" stroke-width="90" fill="none" opacity=".55"/>
          <path d="M${x + 40} -50 C ${x + 160} 300, ${x - 40} 700, ${x + 100} ${H + 50}" stroke="#FFE7C2" stroke-width="6" fill="none" opacity=".09"/>`;
}).join('');
const teeth = Array.from({ length: 49 }, (_, i) => `<path d="M${i * 40} ${H - 150} l20 -24 l20 24z" fill="#C99A45"/>`).join('');
const poster = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <radialGradient id="bg" cx=".35" cy=".3" r="1"><stop offset="0" stop-color="#8E2A3A"/><stop offset=".55" stop-color="#5A1622"/><stop offset="1" stop-color="#1B0A0E"/></radialGradient>
    <linearGradient id="fold" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#FFD9A8" stop-opacity=".25"/></linearGradient>
    <pattern id="b" width="90" height="80" patternUnits="userSpaceOnUse"><path d="M45 22c8 8 8 20 0 26c-8-6-8-18 0-26z" fill="#C99A45" opacity=".55"/></pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H - 200}" fill="url(#b)" opacity=".5"/>
  ${folds}
  <rect y="${H - 200}" width="${W}" height="200" fill="#2A0B12" opacity=".85"/>
  <rect y="${H - 196}" width="${W}" height="4" fill="#C99A45"/>
  ${teeth}
  <rect y="${H - 120}" width="${W}" height="3" fill="#C99A45" opacity=".8"/>
  <rect width="${W}" height="${H}" fill="#1B0A0E" opacity=".25"/>
</svg>`;
await sharp(Buffer.from(poster)).jpeg({ quality: 78, mozjpeg: true }).toFile(path.join(out, 'hero-poster.jpg'));

console.log('Assets written to client/public');
