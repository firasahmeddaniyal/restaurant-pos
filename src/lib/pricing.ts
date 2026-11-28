import type {
  CashierLimits,
  OrderDiscount,
  OrderItem,
  PaymentRecord,
  RefundRecord,
  TaxConfig,
  UserRole,
} from '@/types/pos';

export interface OrderPricingBreakdown {
  activeItemCount: number;
  activeQtyTotal: number;
  unsentQtyTotal: number;
  fireableQtyTotal: number;
  heldQtyTotal: number;
  sentQtyTotal: number;
  subtotalPaise: number;
  discountPaise: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalTaxPaise: number;
  totalPaise: number;
}

export interface SplitCheckSummary {
  checkIndex: number;
  label: string;
  items: OrderItem[];
  subtotalPaise: number;
  discountPaise: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalPaise: number;
}

export interface DiscountValidationResult {
  valid: boolean;
  discountPaise: number;
  error?: string;
}

export interface PaymentSummary {
  collectedPaise: number;
  pendingPaise: number;
  failedPaise: number;
  remainingDuePaise: number;
  isFullyPaid: boolean;
  refundedPaise: number;
  maxRefundablePaise: number;
}

/**
 * Formats an integer amount in paise as INR currency (e.g. 60000 -> "₹600.00").
 */
export function formatINR(paise: number, options?: { stripZeroDecimals?: boolean }): string {
  const isNegative = paise < 0;
  const absPaise = Math.abs(Math.round(paise));
  const rupees = absPaise / 100;
  const hasDecimals = absPaise % 100 !== 0;

  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: options?.stripZeroDecimals && !hasDecimals ? 0 : 2,
    maximumFractionDigits: 2,
  });

  return `${isNegative ? '−' : ''}₹${formatted}`;
}

/**
 * Converts a 24-hour "HH:mm" string (e.g. "14:24") into 12-hour format ("2:24 PM").
 * Already-formatted 12-hour strings are normalized cleanly and returned idempotently.
 */
export function formatTime12h(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (/\b(AM|PM)\b/i.test(trimmed)) return trimmed.toUpperCase().replace(/\s+/g, ' ');
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const hours24 = Number(match[1]);
  const minutes = match[2];
  if (Number.isNaN(hours24) || hours24 < 0 || hours24 > 23) return trimmed;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${period}`;
}

/**
 * Formats a Date instance into a crisp 12-hour clock string (e.g. "2:32 PM").
 */
export function formatClock12h(date: Date = new Date()): string {
  const hours24 = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${period}`;
}

export function getTodayIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayDateWithWeekday(date: Date = new Date()): string {
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
  return `${formatDisplayDate(date)} · ${weekday}`;
}

export function calculateLineTotalPaise(unitTotalPricePaise: number, qty: number): number {
  return Math.round(unitTotalPricePaise * qty);
}

export function computeDiscountPaise(subtotalPaise: number, discount: OrderDiscount | null): number {
  if (!discount || subtotalPaise <= 0 || discount.value <= 0) {
    return 0;
  }
  const raw =
    discount.type === 'PERCENT'
      ? Math.round((subtotalPaise * discount.value) / 100)
      : Math.round(discount.value);
  return Math.min(subtotalPaise, Math.max(0, raw));
}

export function validateDiscount(
  subtotalPaise: number,
  discount: OrderDiscount | null,
  _role?: UserRole,
  _limits?: CashierLimits,
): DiscountValidationResult {
  if (!discount || discount.value <= 0) {
    return { valid: true, discountPaise: 0 };
  }

  if (discount.type === 'PERCENT' && discount.value > 100) {
    return {
      valid: false,
      discountPaise: computeDiscountPaise(subtotalPaise, { type: 'PERCENT', value: 100 }),
      error: 'Percentage discount cannot exceed 100%.',
    };
  }

  const discountPaise = computeDiscountPaise(subtotalPaise, discount);
  return { valid: true, discountPaise };
}

export function calculateOrderPricing(
  items: OrderItem[],
  discount: OrderDiscount | null,
  taxConfig: TaxConfig,
): OrderPricingBreakdown {
  const activeItems = items.filter((item) => item.state !== 'CANCELLED');
  const unsentItems = activeItems.filter((item) => item.state === 'NEW');
  const fireableItems = unsentItems.filter((item) => !item.hold);
  const heldItems = unsentItems.filter((item) => Boolean(item.hold));
  const sentItems = activeItems.filter((item) => item.state === 'SENT');

  const subtotalPaise = activeItems.reduce((sum, item) => sum + item.lineTotalPaise, 0);
  const discountPaise = computeDiscountPaise(subtotalPaise, discount);
  const netAfterDiscount = Math.max(0, subtotalPaise - discountPaise);

  let taxableValuePaise = netAfterDiscount;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let totalPaise = netAfterDiscount;

  if (taxConfig.gstRegistered && netAfterDiscount > 0) {
    if (taxConfig.taxMode === 'EXCLUSIVE') {
      taxableValuePaise = netAfterDiscount;
      cgstPaise = Math.round((taxableValuePaise * taxConfig.cgstRateBps) / 10000);
      sgstPaise = Math.round((taxableValuePaise * taxConfig.sgstRateBps) / 10000);
      totalPaise = taxableValuePaise + cgstPaise + sgstPaise;
    } else {
      const combinedBps = taxConfig.cgstRateBps + taxConfig.sgstRateBps;
      totalPaise = netAfterDiscount;
      taxableValuePaise = Math.round((totalPaise * 10000) / (10000 + combinedBps));
      const totalTax = totalPaise - taxableValuePaise;
      cgstPaise = Math.floor(totalTax / 2);
      sgstPaise = totalTax - cgstPaise;
    }
  }

  const activeQtyTotal = Number(activeItems.reduce((sum, item) => sum + item.qty, 0).toFixed(2));
  const unsentQtyTotal = Number(unsentItems.reduce((sum, item) => sum + item.qty, 0).toFixed(2));
  const fireableQtyTotal = Number(fireableItems.reduce((sum, item) => sum + item.qty, 0).toFixed(2));
  const heldQtyTotal = Number(heldItems.reduce((sum, item) => sum + item.qty, 0).toFixed(2));
  const sentQtyTotal = Number(sentItems.reduce((sum, item) => sum + item.qty, 0).toFixed(2));

  return {
    activeItemCount: activeItems.length,
    activeQtyTotal,
    unsentQtyTotal,
    fireableQtyTotal,
    heldQtyTotal,
    sentQtyTotal,
    subtotalPaise,
    discountPaise,
    taxableValuePaise,
    cgstPaise,
    sgstPaise,
    totalTaxPaise: cgstPaise + sgstPaise,
    totalPaise,
  };
}

export function calculatePaymentSummary(
  totalPaise: number,
  payments: PaymentRecord[],
  refunds: RefundRecord[] = [],
): PaymentSummary {
  let collectedPaise = 0;
  let pendingPaise = 0;
  let failedPaise = 0;

  for (const p of payments) {
    if (p.status === 'SUCCESS') collectedPaise += p.amountPaise;
    else if (p.status === 'PENDING') pendingPaise += p.amountPaise;
    else if (p.status === 'FAILED') failedPaise += p.amountPaise;
  }

  const refundedPaise = refunds.reduce((sum, r) => sum + r.amountPaise, 0);
  const remainingDuePaise = Math.max(0, totalPaise - collectedPaise);

  return {
    collectedPaise,
    pendingPaise,
    failedPaise,
    remainingDuePaise,
    isFullyPaid: totalPaise > 0 && remainingDuePaise === 0,
    refundedPaise,
    maxRefundablePaise: Math.max(0, collectedPaise - refundedPaise),
  };
}

/**
 * Splits an integer paise amount evenly across `ways` shares without losing a single paisa.
 */
export function splitEquallyPaise(totalPaise: number, ways: number): number[] {
  if (ways <= 1) return [totalPaise];
  const base = Math.floor(totalPaise / ways);
  const remainder = totalPaise - base * ways;
  return Array.from({ length: ways }, (_, idx) => (idx === ways - 1 ? base + remainder : base));
}

/**
 * Computes item-assigned split checks whose totals reconcile exactly with the master bill.
 */
export function calculateSplitChecks(
  activeItems: OrderItem[],
  assignments: Record<string, number>,
  checkCount: number,
  masterDiscountPaise: number,
  masterTotalPaise: number,
  taxConfig: TaxConfig,
): SplitCheckSummary[] {
  const masterSubtotal = activeItems.reduce((s, i) => s + i.lineTotalPaise, 0);
  const summaries: SplitCheckSummary[] = [];

  for (let idx = 0; idx < checkCount; idx++) {
    const checkItems = activeItems.filter((item) => (assignments[item.id] ?? 0) === idx);
    const subtotalPaise = checkItems.reduce((s, i) => s + i.lineTotalPaise, 0);
    const proportionalDiscount =
      masterSubtotal > 0 && masterDiscountPaise > 0
        ? Math.round((masterDiscountPaise * subtotalPaise) / masterSubtotal)
        : 0;

    const breakdown = calculateOrderPricing(
      checkItems,
      proportionalDiscount > 0 ? { type: 'FIXED', value: proportionalDiscount } : null,
      taxConfig,
    );

    summaries.push({
      checkIndex: idx,
      label: `Check ${idx + 1}`,
      items: checkItems,
      subtotalPaise,
      discountPaise: breakdown.discountPaise,
      taxableValuePaise: breakdown.taxableValuePaise,
      cgstPaise: breakdown.cgstPaise,
      sgstPaise: breakdown.sgstPaise,
      totalPaise: breakdown.totalPaise,
    });
  }

  // Ensure sum of non-empty check totals matches masterTotalPaise to the exact paisa
  const nonEmptyIndices = summaries
    .map((s, i) => (s.items.length > 0 ? i : -1))
    .filter((i) => i >= 0);

  if (nonEmptyIndices.length > 0 && summaries.reduce((s, c) => s + c.items.length, 0) === activeItems.length) {
    const sumTotal = summaries.reduce((s, c) => s + c.totalPaise, 0);
    const diff = masterTotalPaise - sumTotal;
    if (diff !== 0) {
      const lastIdx = nonEmptyIndices[nonEmptyIndices.length - 1];
      summaries[lastIdx] = {
        ...summaries[lastIdx],
        totalPaise: Math.max(0, summaries[lastIdx].totalPaise + diff),
      };
    }
  }

  return summaries;
}
