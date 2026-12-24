// Built-in copy is only used when the store has no saved page. Admin edits take precedence.
import { prisma } from '../db.ts';
import { returns, shipping } from './terms.ts';

const pages = [
  ['about', 'About Tarun Silk House', `<p>Tarun Silk House sells sarees through our online store, Tarun Silks. We source sarees directly from skilled weavers.</p>
  <p>Browse Meenakari, Kanchipattu, Vintage Kanchipattu, Uppada Pattu, Soft Silks and Muhurtham sarees. Each listing shows photographs and prices in Indian rupees. For help choosing a colour, border or weave, <a href="/pages/contact">contact us</a> before ordering.</p>
  <p><a href="/shop">Browse sarees and prices</a></p>`],
  ['contact', 'Contact Tarun Silk House', `<p>For product questions, delivery updates, payment issues, cancellation requests or damage claims, please contact our store using the details below.</p><p>For an existing purchase, include the order number and, if applicable, the payment reference. Never share your OTP, UPI PIN, password or full card details.</p><p><a href="/track">Track an order</a></p>`],
  ['privacy', 'Privacy Policy', `<h2>Information we use</h2><p>We use the name, contact details, delivery address, order details and payment references you provide to process purchases, arrange delivery and respond to support requests. If you choose location autofill, we use your device location to help fill the delivery address.</p>
  <h2>Accounts and service providers</h2><p>Firebase supports account sign-in and optional notifications. Online payment details are processed through Razorpay. We receive payment references and status to verify orders. We share information needed for fulfilment with our delivery and service providers.</p>
  <h2>Storage and choices</h2><p>We use browser storage for the shopping bag, preferences and saved items. Optional analytics and marketing cookies depend on your consent. If you subscribe to alerts, a device token may be linked to your account. You can disable notifications in device settings.</p>
  <p>We keep order records for fulfilment, support, accounting and applicable record-keeping obligations. To request access, correction or deletion of personal information, or to unsubscribe, <a href="/pages/contact">contact us</a>.</p>`],
  ['terms', 'Terms and Conditions', `<p>These terms cover purchases from Tarun Silk House through tarunsilks.com. Please review the product description, photographs, availability and price before ordering. Screen settings and lighting may affect colour appearance.</p>
  <h2>Prices and orders</h2><p>Prices are displayed in Indian rupees. Review the order summary for discounts, shipping, optional services, the amount payable online and any balance on delivery. Please provide accurate contact and delivery details. Orders depend on stock availability and successful payment verification.</p>
  <p>Use the website lawfully. If a payment appears to have failed after a debit, contact us before paying again. Keep your order number for support.</p>
  <p>Review our <a href="/pages/shipping">shipping and delivery policy</a>, <a href="/pages/refunds">cancellation and refund policy</a>, <a href="/pages/returns">damage exchange policy</a> and <a href="/pages/privacy">privacy policy</a>. These terms do not limit rights available under applicable law.</p>`],
  ['refunds', 'Cancellation and Refund Policy', `<h2>Cancellation requests</h2><p>To request cancellation, <a href="/pages/contact">contact the store</a> as soon as possible with your order number. We will check the order and dispatch status. A request is only confirmed when the store acknowledges cancellation.</p>
  <h2>Returns and damaged sarees</h2><p>We do not offer change-of-mind returns or exchanges. If your saree arrives damaged, please record the parcel opening and contact us with the video and order details. Verified damage qualifies for an exchange. See our <a href="/pages/returns">exchange policy</a>.</p>
  <h2>Refunds and payment issues</h2><p>For duplicate debits, a debit without an order confirmation or an order we cannot fulfil, share your payment reference and order details with us. We will verify the transaction and confirm any refund due, including how any COD advance and fee are treated, the amount and expected processing time. For approved online refunds initiated through Razorpay at normal speed, the amount goes back to the original payment method. Allow 3–5 working days for processing and typically another 5–7 working days for the bank to credit the amount. Timing varies by bank and payment method. This policy does not limit rights under applicable law.</p>`],
  ['faq', 'Frequently asked questions', `<h2>How can I track my order?</h2><p>Use <a href="/track">Track order</a> with your order number and phone number.</p><h2>Can I cancel or exchange?</h2><p>Read our <a href="/pages/refunds">cancellation and refund policy</a> and <a href="/pages/returns">damage exchange policy</a>.</p><h2>When will I receive my order?</h2><p>See <a href="/pages/shipping">shipping and payment</a> for estimated delivery times.</p>`],
  ['shipping', 'Shipping and delivery', shipping],
  ['returns', 'Returns and exchanges', returns],
].map(([slug, title, body]) => ({ slug, title, body, seoTitle: null }));

export const defaults = pages;
export async function storePage(slug: string) {
  return await prisma.page.findUnique({ where: { slug } }) ?? pages.find(p => p.slug === slug);
}
