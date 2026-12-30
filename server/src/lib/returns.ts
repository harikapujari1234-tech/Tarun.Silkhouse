import { z } from 'zod';
import { prisma } from '../db.ts';

export const RETURNS_POLICY_KEY = 'returns_policy';
export const exchangeKey = (orderId: string) => 'exchange:' + orderId;

export const RETURN_STAGES = [
  'Requested',
  'Reviewing',
  'Approved',
  'Declined',
  'Replacement sent',
  'Refunded',
] as const;

export const RETURN_REASONS = [
  'Damaged saree received',
  'Wrong saree received',
  'Defect or missing item',
  'Other',
] as const;

export const returnsPolicySchema = z.object({
  enabled: z.boolean().default(true),
  windowDays: z.number().int().min(1).max(30).default(7),
  requireVideo: z.boolean().default(true),
  conditions: z
    .string()
    .trim()
    .max(500)
    .default(
      'Returns and exchanges are accepted for damaged, defective, or wrong sarees after verification. Please record a clear parcel-opening (unboxing) video.',
    ),
});

export type ReturnsPolicy = z.infer<typeof returnsPolicySchema>;

export const exchangeClaimSchema = z.object({
  stage: z.enum(RETURN_STAGES).default('Requested'),
  notes: z.string().max(2000).default(''),
  reply: z.string().max(1000).default(''),
  video: z.union([z.literal(''), z.string().url().startsWith('https://').max(1200)]).default(''),
  reason: z.string().max(120).default(''),
  description: z.string().max(1500).default(''),
  requestedBy: z.enum(['customer', 'admin']).default('admin'),
  requestedAt: z.string().default(''),
  updatedAt: z.string().default(''),
});

export type ExchangeClaim = z.infer<typeof exchangeClaimSchema>;

export const defaultReturnsPolicy: ReturnsPolicy = {
  enabled: true,
  windowDays: 7,
  requireVideo: true,
  conditions:
    'Returns and exchanges are accepted for damaged, defective, or wrong sarees after verification. Please record a clear parcel-opening (unboxing) video.',
};

export async function getReturnsPolicy(): Promise<ReturnsPolicy> {
  const row = await prisma.setting.findUnique({ where: { key: RETURNS_POLICY_KEY } });
  const parsed = returnsPolicySchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : defaultReturnsPolicy;
}

export async function getExchangeClaim(orderId: string): Promise<ExchangeClaim | null> {
  const row = await prisma.setting.findUnique({ where: { key: exchangeKey(orderId) } });
  if (!row) return null;
  const parsed = exchangeClaimSchema.safeParse(row.value);
  return parsed.success ? parsed.data : null;
}

export type PublicReturnStatus = {
  enabled: boolean;
  windowDays: number;
  requireVideo: boolean;
  conditions: string;
  eligible: boolean;
  reason?: string;
  deadline?: string;
  claim: {
    stage: (typeof RETURN_STAGES)[number];
    video: string;
    reason: string;
    description: string;
    reply: string;
    requestedAt: string;
    updatedAt: string;
  } | null;
};

export function buildReturnStatus(
  order: { status: string; events: { status: string; createdAt: Date }[] },
  policy: ReturnsPolicy,
  claim: ExchangeClaim | null,
): PublicReturnStatus {
  const deliveredEvent = order.events.find((e) => e.status === 'DELIVERED');
  const deliveredMs = deliveredEvent?.createdAt?.getTime();
  const deadlineMs = deliveredMs ? deliveredMs + policy.windowDays * 86_400_000 : undefined;
  const deadline = deadlineMs ? new Date(deadlineMs).toISOString() : undefined;

  let eligible = false;
  let reason: string | undefined;
  if (claim) {
    eligible = false;
  } else if (order.status !== 'DELIVERED') {
    reason = 'Return requests open once your order is marked Delivered.';
  } else if (!policy.enabled) {
    reason = 'Online return requests are currently paused. Please contact the store.';
  } else if (deadlineMs && Date.now() > deadlineMs) {
    reason = `The ${policy.windowDays}-day return window for this order has ended.`;
  } else {
    eligible = true;
  }

  return {
    enabled: policy.enabled,
    windowDays: policy.windowDays,
    requireVideo: policy.requireVideo,
    conditions: policy.conditions,
    eligible,
    reason,
    deadline,
    claim: claim
      ? {
          stage: claim.stage,
          video: claim.video,
          reason: claim.reason,
          description: claim.description,
          reply: claim.reply,
          requestedAt: claim.requestedAt,
          updatedAt: claim.updatedAt,
        }
      : null,
  };
}

export async function getReturnStatusMap(orderIds: string[]) {
  const map = new Map<string, ExchangeClaim>();
  if (!orderIds.length) return map;
  const keys = orderIds.map(exchangeKey);
  const rows = await prisma.setting.findMany({ where: { key: { in: keys } } });
  for (const r of rows) {
    const parsed = exchangeClaimSchema.safeParse(r.value);
    if (parsed.success) map.set(r.key.slice('exchange:'.length), parsed.data);
  }
  return map;
}
