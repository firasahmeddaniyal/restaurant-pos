import { describe, expect, it } from 'vitest';
import {
  calculateLineTotalPaise,
  calculateOrderPricing,
  calculatePaymentSummary,
  calculateSplitChecks,
  formatINR,
  formatTime12h,
  splitEquallyPaise,
  validateDiscount,
} from './pricing';
import * as XLSX from 'xlsx';
import { parseMenuSpreadsheet } from './menuImport';
import { aggregateDailyRange, buildDailyReportCsv, buildOrdersRegisterCsv, buildReportExcelWorkbook } from './reports';
import { HISTORICAL_DAILY_SALES, INITIAL_BRANCHES, INITIAL_CATEGORIES, INITIAL_MENU_ITEMS, INITIAL_ORDERS } from '@/data/mockRestaurant';
import type { OrderItem, PaymentRecord, TaxConfig } from '@/types/pos';

const defaultGst: TaxConfig = {
  gstRegistered: true,
  gstin: '29ABCDE1234F1Z5',
  taxMode: 'EXCLUSIVE',
  cgstRateBps: 250,
  sgstRateBps: 250,
  invoicePrefix: 'ST/26-27/',
  nextInvoiceSequence: 881,
};

function makeItem(overrides: Partial<OrderItem>): OrderItem {
  return {
    id: 'oi-1',
    menuItemId: 'm-1',
    itemName: 'Paneer Butter Masala',
    unitBasePricePaise: 28000,
    modifiers: [],
    unitTotalPricePaise: 28000,
    qty: 1,
    lineTotalPaise: 28000,
    state: 'SENT',
    ...overrides,
  };
}

describe('AppelloPOS pricing engine', () => {
  it('matches Figma order #1042 math: ₹600 subtotal, 10% discount, 2.5% CGST + 2.5% SGST = ₹567.00', () => {
    const items = [
      makeItem({ id: '1', unitTotalPricePaise: 32000, qty: 1, lineTotalPaise: 32000, state: 'SENT' }),
      makeItem({ id: '2', unitTotalPricePaise: 6000, qty: 2, lineTotalPaise: 12000, state: 'SENT' }),
      makeItem({ id: '3', unitTotalPricePaise: 8000, qty: 2, lineTotalPaise: 16000, state: 'NEW' }),
    ];
    const result = calculateOrderPricing(items, { type: 'PERCENT', value: 10 }, defaultGst);

    expect(result.subtotalPaise).toBe(60000);
    expect(result.discountPaise).toBe(6000);
    expect(result.taxableValuePaise).toBe(54000);
    expect(result.cgstPaise).toBe(1350);
    expect(result.sgstPaise).toBe(1350);
    expect(result.totalPaise).toBe(56700);
    expect(result.unsentQtyTotal).toBe(2);
    expect(result.sentQtyTotal).toBe(3);
  });

  it('excludes cancelled items and supports decimal quantities', () => {
    const line = calculateLineTotalPaise(28000, 0.5);
    expect(line).toBe(14000);

    const items = [
      makeItem({ id: '1', qty: 0.5, lineTotalPaise: line, state: 'NEW' }),
      makeItem({ id: '2', qty: 2, lineTotalPaise: 12000, state: 'CANCELLED' }),
    ];
    const result = calculateOrderPricing(items, null, defaultGst);
    expect(result.subtotalPaise).toBe(14000);
    expect(result.activeItemCount).toBe(1);
    expect(result.activeQtyTotal).toBe(0.5);
  });

  it('extracts inclusive GST cleanly when taxMode is INCLUSIVE', () => {
    const items = [makeItem({ unitTotalPricePaise: 21000, qty: 1, lineTotalPaise: 21000 })];
    const result = calculateOrderPricing(items, null, { ...defaultGst, taxMode: 'INCLUSIVE' });
    expect(result.totalPaise).toBe(21000);
    expect(result.taxableValuePaise).toBe(20000);
    expect(result.cgstPaise).toBe(500);
    expect(result.sgstPaise).toBe(500);
  });

  it('allows full discount access for both cashiers and owners up to 100%', () => {
    const limits = { discountPercentLimit: 10, discountFixedLimitPaise: 10000 };
    expect(validateDiscount(60000, { type: 'PERCENT', value: 25 }, 'CASHIER', limits).valid).toBe(true);
    expect(validateDiscount(60000, { type: 'FIXED', value: 25000 }, 'CASHIER', limits).valid).toBe(true);
    expect(validateDiscount(60000, { type: 'PERCENT', value: 15 }, 'OWNER', limits).valid).toBe(true);
    expect(validateDiscount(60000, { type: 'PERCENT', value: 110 }, 'CASHIER', limits).valid).toBe(false);
  });

  it('counts only SUCCESS payments toward settlement and ignores PENDING/FAILED', () => {
    const payments: PaymentRecord[] = [
      { id: 'p1', method: 'UPI', status: 'SUCCESS', amountPaise: 30000, recordedBy: 'Priya', createdAt: '14:35' },
      { id: 'p2', method: 'UPI', status: 'PENDING', amountPaise: 26700, recordedBy: 'Priya', createdAt: '14:36' },
      { id: 'p3', method: 'CARD', status: 'FAILED', amountPaise: 26700, recordedBy: 'Priya', createdAt: '14:36' },
    ];
    const summary = calculatePaymentSummary(56700, payments);
    expect(summary.collectedPaise).toBe(30000);
    expect(summary.remainingDuePaise).toBe(26700);
    expect(summary.isFullyPaid).toBe(false);
  });

  it('splits paise equally with exact sum preservation and formats INR cleanly', () => {
    const shares = splitEquallyPaise(56700, 4);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(56700);
    expect(formatINR(2847600, { stripZeroDecimals: true })).toBe('₹28,476');
    expect(formatINR(56700)).toBe('₹567.00');
  });

  it('tracks held vs fireable unsent quantities and reconciles split-by-item checks to exact total', () => {
    const items = [
      makeItem({ id: 'a', unitTotalPricePaise: 32000, qty: 1, lineTotalPaise: 32000, state: 'NEW', hold: false }),
      makeItem({ id: 'b', unitTotalPricePaise: 10000, qty: 1, lineTotalPaise: 10000, state: 'NEW', hold: true }),
    ];
    const pricing = calculateOrderPricing(items, { type: 'PERCENT', value: 10 }, defaultGst);
    expect(pricing.fireableQtyTotal).toBe(1);
    expect(pricing.heldQtyTotal).toBe(1);
    expect(pricing.unsentQtyTotal).toBe(2);

    const checks = calculateSplitChecks(
      items,
      { a: 0, b: 1 },
      2,
      pricing.discountPaise,
      pricing.totalPaise,
      defaultGst,
    );
    expect(checks[0].totalPaise + checks[1].totalPaise).toBe(pricing.totalPaise);
  });

  it('converts 24-hour HH:mm strings cleanly to 12-hour format and stays idempotent', () => {
    expect(formatTime12h('00:05')).toBe('12:05 AM');
    expect(formatTime12h('09:00')).toBe('9:00 AM');
    expect(formatTime12h('12:30')).toBe('12:30 PM');
    expect(formatTime12h('14:24')).toBe('2:24 PM');
    expect(formatTime12h('2:24 pm')).toBe('2:24 PM');
  });

  it('parses CSV and Excel menu sheets with simple Price, custom size Price columns, and row validation', async () => {
    const sampleData = [
      {
        'Item Name': 'Dal Tadka',
        Category: 'Main course',
        Price: '',
        'Quarter Price': 110,
        'Half Price': 150,
        'Full Price': 240,
        'Veg / Non-Veg': 'Veg',
        Favourite: 'Yes',
        Available: 'Yes',
      },
      {
        'Item Name': 'Kesar Pista Lassi',
        Category: 'Beverages',
        Price: 130,
        'Quarter Price': '',
        'Half Price': '',
        'Full Price': '',
        'Veg / Non-Veg': 'Veg',
        Favourite: 'No',
        Available: 'Yes',
      },
      {
        'Item Name': 'Bad Row',
        Category: 'Breads',
        Price: -25,
        'Quarter Price': '',
        'Half Price': '',
        'Full Price': '',
        'Veg / Non-Veg': 'Veg',
        Favourite: 'No',
        Available: 'Yes',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Menu');
    const xlsxBytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const xlsxResult = await parseMenuSpreadsheet(xlsxBytes, INITIAL_CATEGORIES, INITIAL_MENU_ITEMS);
    expect(xlsxResult.rows).toHaveLength(3);
    expect(xlsxResult.rows[0].action).toBe('UPDATE');
    expect(xlsxResult.rows[0].item?.variants?.map((v) => v.name)).toEqual(['Quarter', 'Half', 'Full']);
    expect(xlsxResult.rows[0].item?.variants?.[2].pricePaise).toBe(24000);
    expect(xlsxResult.rows[1].action).toBe('CREATE');
    expect(xlsxResult.rows[1].item?.directPricePaise).toBe(13000);
    expect(xlsxResult.rows[2].action).toBe('ERROR');

    const csvText = XLSX.utils.sheet_to_csv(ws);
    const csvBytes = new TextEncoder().encode(csvText).buffer;
    const csvResult = await parseMenuSpreadsheet(csvBytes, INITIAL_CATEGORIES, INITIAL_MENU_ITEMS);
    expect(csvResult.rows.filter((r) => Boolean(r.item))).toHaveLength(2);
  });

  it('aggregates single day, month, and custom date ranges and builds CSV & multi-sheet Excel exports', async () => {
    const firstDay = HISTORICAL_DAILY_SALES[0].isoDate;
    const lastDay = HISTORICAL_DAILY_SALES[HISTORICAL_DAILY_SALES.length - 1].isoDate;
    const multiSummary = aggregateDailyRange(HISTORICAL_DAILY_SALES, firstDay, lastDay);
    expect(multiSummary.matchedDays).toHaveLength(HISTORICAL_DAILY_SALES.length);

    const targetPinnedDay = HISTORICAL_DAILY_SALES[HISTORICAL_DAILY_SALES.length - 3].isoDate;
    const singleDay = aggregateDailyRange(HISTORICAL_DAILY_SALES, targetPinnedDay, targetPinnedDay);
    expect(singleDay.orders).toBe(25);
    expect(singleDay.salesPaise).toBe(2600000);
    expect(singleDay.bars).toHaveLength(7);

    const csv = buildDailyReportCsv(singleDay, 'Single day');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(targetPinnedDay);
    expect(csv).toContain('TOTAL');
    expect(csv).toContain('26000.00');

    const ordersCsv = buildOrdersRegisterCsv(INITIAL_ORDERS, INITIAL_BRANCHES[0]);
    expect(ordersCsv.startsWith('\uFEFF')).toBe(true);
    expect(ordersCsv).toContain('#1041');
    expect(ordersCsv).toContain('Invoice / Bill #');

    const { workbook } = await buildReportExcelWorkbook({
      summary: singleDay,
      orders: INITIAL_ORDERS,
      branch: INITIAL_BRANCHES[0],
      refundsPaise: 12000,
      periodLabel: targetPinnedDay,
    });
    expect(workbook.SheetNames).toEqual(['Summary', 'Daily Breakdown', 'Orders & Bills']);
  });
});
