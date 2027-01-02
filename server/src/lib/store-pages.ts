// Built-in copy is only used when the store has no saved page. Admin edits take precedence.
import { prisma } from '../db.ts';
import { policies } from './policies.ts';

const pages = [
  ['contact', 'Contact Tarun Silk House', `<p>For product questions, delivery updates, payment issues, cancellation requests or damage claims, please contact our store using the details below.</p><p>For an existing purchase, include the order number and, if applicable, the payment reference. Never share your OTP, UPI PIN, password or full card details.</p><p><a href="/track">Track an order</a></p>`],
  ['faq', 'Frequently asked questions', `<h2>How can I track my order?</h2><p>Use <a href="/track">Track order</a> with your order number and phone number.</p><h2>Can I cancel or exchange?</h2><p>Read our <a href="/pages/refunds">cancellation policy</a> and <a href="/pages/returns">return and exchange policy</a>.</p><h2>When will I receive my order?</h2><p>See <a href="/pages/shipping">shipping policy</a> for estimated delivery times.</p>`],
].map(([slug, title, body]) => ({ slug, title, body })).concat(policies).map((p) => ({ ...p, seoTitle: null }));

export const defaults = pages;
export async function storePage(slug: string) {
  return await prisma.page.findUnique({ where: { slug } }) ?? pages.find(p => p.slug === slug);
}
