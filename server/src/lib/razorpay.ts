import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../env.ts';
import { HttpError } from './errors.ts';

const clean = (v?: string) => v?.trim().replace(/^["']|["']$/g, '') || '';

export const razorpayKeyId = () => clean(env.RAZORPAY_KEY_ID);
const razorpayKeySecret = () => clean(env.RAZORPAY_KEY_SECRET);
export const razorpayWebhookSecret = () => clean(env.RAZORPAY_WEBHOOK_SECRET);

let client: Razorpay | null = null;
let clientKey = '';
export function razorpay(): Razorpay {
  const key_id = razorpayKeyId();
  const key_secret = razorpayKeySecret();
  if (!key_id || !key_secret) {
    throw new HttpError(503, 'Online payment is not configured yet. Please contact the store.', 'payments_off');
  }
  const sig = `${key_id}:${key_secret}`;
  if (!client || clientKey !== sig) {
    client = new Razorpay({ key_id, key_secret });
    clientKey = sig;
  }
  return client;
}

export const razorpayEnabled = () => !!(razorpayKeyId() && razorpayKeySecret());

function safeEqual(a: string, b: string) {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

/** Checkout handler signature: HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string) {
  const secret = razorpayKeySecret();
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook secret). */
export function verifyWebhookSignature(rawBody: Buffer, signature: string) {
  const secret = razorpayWebhookSecret();
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}
