import type { HistoricalDailyRecord } from '@/data/mockRestaurant';
import type { Order, RestaurantBranch } from '@/types/pos';
import { calculateOrderPricing, formatINR, formatTime12h, getTodayIsoDate } from './pricing';

export interface SalesBarPoint {
  label: string;
  salesPaise: number;
  orders: number;
  isCurrent?: boolean;
}

export interface OrderTypeBreakdownRow {
  name: string;
  orders: number;
  sales: number;
}

export interface AggregatedReportSummary {
  matchedDays: HistoricalDailyRecord[];
  orders: number;
  salesPaise: number;
  prevOrders: number;
  prevSalesPaise: number;
  prevLabel: string;
  dineInOrders: number;
  dineInSalesPaise: number;
  takeawayOrders: number;
  takeawaySalesPaise: number;
  deliveryOrders: number;
  deliverySalesPaise: number;
  cashPaise: number;
  upiPaise: number;
  cardPaise: number;
  gstPaise: number;
  discountsPaise: number;
  bars: SalesBarPoint[];
  orderTypes: OrderTypeBreakdownRow[];
}

export interface OrderRegisterRow {
  billOrInvoice: string;
  orderNumber: string;
  businessDate: string;
  time12h: string;
  serviceType: string;
  contextLabel: string;
  itemsSummary: string;
  subtotalInr: string;
  discountInr: string;
  cgstInr: string;
  sgstInr: string;
  totalInr: string;
  paymentMethods: string;
  refundsInr: string;
  status: string;
}

export function formatShortIsoDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function getMonthBounds(
  yearMonth: string,
  todayIso: string = getTodayIsoDate(),
): { startIso: string; endIso: string; label: string } {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || new Date().getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const startIso = `${year}-${String(month).padStart(2, '0')}-01`;
  const maxDayIso = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const endIso = maxDayIso > todayIso && startIso <= todayIso ? todayIso : maxDayIso;
  const dt = new Date(year, month - 1, 1);
  return {
    startIso,
    endIso,
    label: dt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
  };
}

function buildSingleDayHourlyBars(
  day: HistoricalDailyRecord,
  isTodayLive: boolean,
): SalesBarPoint[] {
  if (isTodayLive) {
    const earlierHourly = [
      { label: '8 AM', salesPaise: 195000, orders: 2 },
      { label: '9 AM', salesPaise: 312000, orders: 3 },
      { label: '10 AM', salesPaise: 384000, orders: 4 },
      { label: '11 AM', salesPaise: 492000, orders: 4 },
      { label: '12 PM', salesPaise: 641100, orders: 6 },
      { label: '1 PM', salesPaise: 582000, orders: 5 },
    ];
    const earlierTotal = earlierHourly.reduce((s, h) => s + h.salesPaise, 0);
    const earlierOrders = earlierHourly.reduce((s, h) => s + h.orders, 0);
    return [
      ...earlierHourly,
      {
        label: '2 PM',
        salesPaise: Math.max(0, day.salesPaise - earlierTotal),
        orders: Math.max(0, day.orders - earlierOrders),
        isCurrent: true,
      },
    ];
  }

  const weights = [
    { label: '11 AM', w: 0.09 },
    { label: '12 PM', w: 0.16 },
    { label: '1 PM', w: 0.19 },
    { label: '2 PM', w: 0.12 },
    { label: '7 PM', w: 0.15 },
    { label: '8 PM', w: 0.18 },
    { label: '9 PM', w: 0.11 },
  ];

  let allocatedSales = 0;
  let allocatedOrders = 0;
  return weights.map((slot, idx) => {
    const isLast = idx === weights.length - 1;
    const sales = isLast
      ? Math.max(0, day.salesPaise - allocatedSales)
      : Math.round(day.salesPaise * slot.w);
    const orders = isLast
      ? Math.max(0, day.orders - allocatedOrders)
      : Math.round(day.orders * slot.w);
    allocatedSales += sales;
    allocatedOrders += orders;
    return {
      label: slot.label,
      salesPaise: sales,
      orders,
    };
  });
}

function buildMultiDayBars(
  days: HistoricalDailyRecord[],
  todayIso: string,
): SalesBarPoint[] {
  if (days.length <= 14) {
    return days.map((d) => ({
      label: d.label,
      salesPaise: d.salesPaise,
      orders: d.orders,
      isCurrent: d.isoDate === todayIso,
    }));
  }

  const chunkSize = Math.ceil(days.length / 7);
  const bars: SalesBarPoint[] = [];
  for (let i = 0; i < days.length; i += chunkSize) {
    const slice = days.slice(i, i + chunkSize);
    const first = slice[0];
    const last = slice[slice.length - 1];
    bars.push({
      label: first.isoDate === last.isoDate ? first.label : `${first.label.slice(0, 2)}–${last.label}`,
      salesPaise: slice.reduce((s, d) => s + d.salesPaise, 0),
      orders: slice.reduce((s, d) => s + d.orders, 0),
      isCurrent: slice.some((d) => d.isoDate === todayIso),
    });
  }
  return bars;
}

/**
 * Aggregates historical daily baselines and live Today performance across any date range.
 */
export function aggregateDailyRange(
  allDays: HistoricalDailyRecord[],
  rawStartIso: string,
  rawEndIso: string,
  todayIso: string = getTodayIsoDate(),
): AggregatedReportSummary {
  const startIso = rawStartIso <= rawEndIso ? rawStartIso : rawEndIso;
  const endIso = rawStartIso <= rawEndIso ? rawEndIso : rawStartIso;

  const matchedDays = allDays.filter((d) => d.isoDate >= startIso && d.isoDate <= endIso);
  const orders = matchedDays.reduce((s, d) => s + d.orders, 0);
  const salesPaise = matchedDays.reduce((s, d) => s + d.salesPaise, 0);
  const dineInOrders = matchedDays.reduce((s, d) => s + d.dineInOrders, 0);
  const dineInSalesPaise = matchedDays.reduce((s, d) => s + d.dineInSalesPaise, 0);
  const takeawayOrders = matchedDays.reduce((s, d) => s + d.takeawayOrders, 0);
  const takeawaySalesPaise = matchedDays.reduce((s, d) => s + d.takeawaySalesPaise, 0);
  const deliveryOrders = matchedDays.reduce((s, d) => s + d.deliveryOrders, 0);
  const deliverySalesPaise = matchedDays.reduce((s, d) => s + d.deliverySalesPaise, 0);
  const cashPaise = matchedDays.reduce((s, d) => s + d.cashPaise, 0);
  const upiPaise = matchedDays.reduce((s, d) => s + d.upiPaise, 0);
  const cardPaise = matchedDays.reduce((s, d) => s + d.cardPaise, 0);
  const gstPaise = matchedDays.reduce((s, d) => s + d.gstPaise, 0);
  const discountsPaise = matchedDays.reduce((s, d) => s + d.discountsPaise, 0);

  const firstIdx = allDays.findIndex((d) => d.isoDate >= startIso);
  const spanLength = Math.max(1, matchedDays.length);
  const prevSlice =
    firstIdx > 0 ? allDays.slice(Math.max(0, firstIdx - spanLength), firstIdx) : [];
  const prevOrders = prevSlice.reduce((s, d) => s + d.orders, 0);
  const prevSalesPaise = prevSlice.reduce((s, d) => s + d.salesPaise, 0);
  const prevLabel =
    spanLength === 1
      ? prevSlice[0]?.label ?? 'prior day'
      : `prior ${prevSlice.length || spanLength}d`;

  let bars: SalesBarPoint[] = [];
  if (startIso === endIso && matchedDays.length === 1) {
    bars = buildSingleDayHourlyBars(matchedDays[0], startIso === todayIso);
  } else if (matchedDays.length > 0) {
    bars = buildMultiDayBars(matchedDays, todayIso);
  }

  return {
    matchedDays,
    orders,
    salesPaise,
    prevOrders,
    prevSalesPaise,
    prevLabel,
    dineInOrders,
    dineInSalesPaise,
    takeawayOrders,
    takeawaySalesPaise,
    deliveryOrders,
    deliverySalesPaise,
    cashPaise,
    upiPaise,
    cardPaise,
    gstPaise,
    discountsPaise,
    bars,
    orderTypes: [
      { name: 'Dine-in', orders: dineInOrders, sales: dineInSalesPaise },
      { name: 'Takeaway', orders: takeawayOrders, sales: takeawaySalesPaise },
      { name: 'Delivery', orders: deliveryOrders, sales: deliverySalesPaise },
    ],
  };
}

function csvCell(val: string | number): string {
  const s = String(val);
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsvText(rows: Array<Array<string | number>>): string {
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

function fmtInrNum(paise: number): string {
  return (paise / 100).toFixed(2);
}

export function buildDailyReportCsv(
  summary: AggregatedReportSummary,
  periodLabel: string,
): string {
  const header = [
    'Date',
    'Period Label',
    'Completed Orders',
    'Dine-in Orders',
    'Dine-in Sales (INR)',
    'Takeaway Orders',
    'Takeaway Sales (INR)',
    'Delivery Orders',
    'Delivery Sales (INR)',
    'Cash (INR)',
    'UPI (INR)',
    'Card (INR)',
    'Discounts (INR)',
    'GST Collected (INR)',
    'Total Sales (INR)',
  ];

  const rows: Array<Array<string | number>> = summary.matchedDays.map((d) => [
    d.isoDate,
    d.label,
    d.orders,
    d.dineInOrders,
    fmtInrNum(d.dineInSalesPaise),
    d.takeawayOrders,
    fmtInrNum(d.takeawaySalesPaise),
    d.deliveryOrders,
    fmtInrNum(d.deliverySalesPaise),
    fmtInrNum(d.cashPaise),
    fmtInrNum(d.upiPaise),
    fmtInrNum(d.cardPaise),
    fmtInrNum(d.discountsPaise),
    fmtInrNum(d.gstPaise),
    fmtInrNum(d.salesPaise),
  ]);

  rows.push([
    periodLabel,
    'TOTAL',
    summary.orders,
    summary.dineInOrders,
    fmtInrNum(summary.dineInSalesPaise),
    summary.takeawayOrders,
    fmtInrNum(summary.takeawaySalesPaise),
    summary.deliveryOrders,
    fmtInrNum(summary.deliverySalesPaise),
    fmtInrNum(summary.cashPaise),
    fmtInrNum(summary.upiPaise),
    fmtInrNum(summary.cardPaise),
    fmtInrNum(summary.discountsPaise),
    fmtInrNum(summary.gstPaise),
    fmtInrNum(summary.salesPaise),
  ]);

  return toCsvText([header, ...rows]);
}

export function filterOrdersForReportRange(
  orders: Order[],
  rawStartIso: string,
  rawEndIso: string,
): Order[] {
  const startIso = rawStartIso <= rawEndIso ? rawStartIso : rawEndIso;
  const endIso = rawStartIso <= rawEndIso ? rawEndIso : rawStartIso;
  return orders.filter((o) => o.businessDate >= startIso && o.businessDate <= endIso);
}

export function buildOrdersRegisterRows(
  orders: Order[],
  branch: RestaurantBranch,
): OrderRegisterRow[] {
  return orders.map((o) => {
    const pricing = calculateOrderPricing(o.items, o.discount, branch.taxConfig);
    const activeItems = o.items.filter((i) => i.state !== 'CANCELLED');
    const itemsSummary = activeItems
      .map((i) => `${i.qty}x ${i.itemName}${i.variantName ? ` (${i.variantName})` : ''}`)
      .join('; ');
    const paymentMethods = Array.from(
      new Set(o.payments.filter((p) => p.status === 'SUCCESS').map((p) => p.method)),
    ).join(' + ');
    const refundedPaise = o.refunds.reduce((s, r) => s + r.amountPaise, 0);

    return {
      billOrInvoice: o.bill?.invoiceNumber ?? o.bill?.billNumber ?? 'Unbilled',
      orderNumber: `#${o.orderNumber}`,
      businessDate: o.businessDate,
      time12h: formatTime12h(o.openedAt),
      serviceType:
        o.serviceType === 'DINE_IN'
          ? 'Dine-in'
          : o.serviceType === 'TAKEAWAY'
            ? 'Takeaway'
            : 'Delivery',
      contextLabel: o.tableCode ?? o.customerLabel ?? o.serviceType,
      itemsSummary: itemsSummary || 'No active items',
      subtotalInr: fmtInrNum(o.bill?.subtotalPaise ?? pricing.subtotalPaise),
      discountInr: fmtInrNum(o.bill?.discountPaise ?? pricing.discountPaise),
      cgstInr: fmtInrNum(o.bill?.cgstPaise ?? pricing.cgstPaise),
      sgstInr: fmtInrNum(o.bill?.sgstPaise ?? pricing.sgstPaise),
      totalInr: fmtInrNum(o.bill?.totalPaise ?? pricing.totalPaise),
      paymentMethods: paymentMethods || '—',
      refundsInr: fmtInrNum(refundedPaise),
      status: o.status,
    };
  });
}

export function buildOrdersRegisterCsv(
  orders: Order[],
  branch: RestaurantBranch,
): string {
  const header = [
    'Invoice / Bill #',
    'Order #',
    'Date',
    'Time',
    'Service',
    'Table / Guest',
    'Items',
    'Subtotal (INR)',
    'Discount (INR)',
    'CGST (INR)',
    'SGST (INR)',
    'Total (INR)',
    'Payment Method',
    'Refunds (INR)',
    'Status',
  ];
  const register = buildOrdersRegisterRows(orders, branch);
  const rows = register.map((r) => [
    r.billOrInvoice,
    r.orderNumber,
    r.businessDate,
    r.time12h,
    r.serviceType,
    r.contextLabel,
    r.itemsSummary,
    r.subtotalInr,
    r.discountInr,
    r.cgstInr,
    r.sgstInr,
    r.totalInr,
    r.paymentMethods,
    r.refundsInr,
    r.status,
  ]);

  return toCsvText([header, ...rows]);
}

export interface ExcelWorkbookParams {
  summary: AggregatedReportSummary;
  orders: Order[];
  branch: RestaurantBranch;
  refundsPaise: number;
  periodLabel: string;
}

/**
 * Builds a structured 3-sheet Excel (.xlsx) workbook in memory using lazy-loaded SheetJS.
 */
export async function buildReportExcelWorkbook(params: ExcelWorkbookParams) {
  const XLSX = await import('xlsx');
  const { summary, orders, branch, refundsPaise, periodLabel } = params;
  const collectedTotal = summary.cashPaise + summary.upiPaise + summary.cardPaise;
  const aovPaise = summary.orders > 0 ? Math.round(summary.salesPaise / summary.orders) : 0;

  // Sheet 1: Executive Summary
  const summaryRows: Array<Array<string | number>> = [
    ['AppelloPOS Sales & GST Report', ''],
    ['Restaurant Name', branch.tenantName],
    ['City', branch.city || branch.branchName],
    ['Address', branch.address],
    ['GSTIN', branch.taxConfig.gstRegistered ? branch.taxConfig.gstin : 'GST Disabled'],
    ['FSSAI License No.', branch.fssaiNumber || '—'],
    ['Report Period', periodLabel],
    ['Generated At', new Date().toLocaleString('en-IN')],
    ['', ''],
    ['Metric', 'Value'],
    ['Days Covered', summary.matchedDays.length],
    ['Completed Orders', summary.orders],
    ['Completed Sales (INR)', fmtInrNum(summary.salesPaise)],
    ['Average Order Value (INR)', fmtInrNum(aovPaise)],
    ['Bill Discounts (INR)', fmtInrNum(summary.discountsPaise)],
    ['GST Collected (INR)', fmtInrNum(summary.gstPaise)],
    ['Owner Refunds (INR)', fmtInrNum(refundsPaise)],
    ['Net After Refunds (INR)', fmtInrNum(collectedTotal - refundsPaise)],
    ['', ''],
    ['Payment Collections', 'Amount (INR)'],
    ['Cash', fmtInrNum(summary.cashPaise)],
    ['UPI', fmtInrNum(summary.upiPaise)],
    ['Card', fmtInrNum(summary.cardPaise)],
    ['Total Collected', fmtInrNum(collectedTotal)],
    ['', ''],
    ['Channel Breakdown', 'Orders / Sales (INR)'],
    ['Dine-in', `${summary.dineInOrders} orders / ${fmtInrNum(summary.dineInSalesPaise)}`],
    ['Takeaway', `${summary.takeawayOrders} orders / ${fmtInrNum(summary.takeawaySalesPaise)}`],
    ['Delivery', `${summary.deliveryOrders} orders / ${fmtInrNum(summary.deliverySalesPaise)}`],
  ];

  // Sheet 2: Daily Breakdown
  const dailyAoa: Array<Array<string | number>> = [
    [
      'Date',
      'Period Label',
      'Completed Orders',
      'Dine-in Orders',
      'Dine-in Sales (INR)',
      'Takeaway Orders',
      'Takeaway Sales (INR)',
      'Delivery Orders',
      'Delivery Sales (INR)',
      'Cash (INR)',
      'UPI (INR)',
      'Card (INR)',
      'Discounts (INR)',
      'GST Collected (INR)',
      'Total Sales (INR)',
    ],
    ...summary.matchedDays.map((d) => [
      d.isoDate,
      d.label,
      d.orders,
      d.dineInOrders,
      Number(fmtInrNum(d.dineInSalesPaise)),
      d.takeawayOrders,
      Number(fmtInrNum(d.takeawaySalesPaise)),
      d.deliveryOrders,
      Number(fmtInrNum(d.deliverySalesPaise)),
      Number(fmtInrNum(d.cashPaise)),
      Number(fmtInrNum(d.upiPaise)),
      Number(fmtInrNum(d.cardPaise)),
      Number(fmtInrNum(d.discountsPaise)),
      Number(fmtInrNum(d.gstPaise)),
      Number(fmtInrNum(d.salesPaise)),
    ]),
    [
      periodLabel,
      'TOTAL',
      summary.orders,
      summary.dineInOrders,
      Number(fmtInrNum(summary.dineInSalesPaise)),
      summary.takeawayOrders,
      Number(fmtInrNum(summary.takeawaySalesPaise)),
      summary.deliveryOrders,
      Number(fmtInrNum(summary.deliverySalesPaise)),
      Number(fmtInrNum(summary.cashPaise)),
      Number(fmtInrNum(summary.upiPaise)),
      Number(fmtInrNum(summary.cardPaise)),
      Number(fmtInrNum(summary.discountsPaise)),
      Number(fmtInrNum(summary.gstPaise)),
      Number(fmtInrNum(summary.salesPaise)),
    ],
  ];

  // Sheet 3: Orders & Bills Register
  const register = buildOrdersRegisterRows(orders, branch);
  const ordersAoa: Array<Array<string | number>> = [
    [
      'Invoice / Bill #',
      'Order #',
      'Date',
      'Time',
      'Service',
      'Table / Guest',
      'Items',
      'Subtotal (INR)',
      'Discount (INR)',
      'CGST (INR)',
      'SGST (INR)',
      'Total (INR)',
      'Payment Method',
      'Refunds (INR)',
      'Status',
    ],
    ...register.map((r) => [
      r.billOrInvoice,
      r.orderNumber,
      r.businessDate,
      r.time12h,
      r.serviceType,
      r.contextLabel,
      r.itemsSummary,
      Number(r.subtotalInr),
      Number(r.discountInr),
      Number(r.cgstInr),
      Number(r.sgstInr),
      Number(r.totalInr),
      r.paymentMethods,
      Number(r.refundsInr),
      r.status,
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 36 }];

  const wsDaily = XLSX.utils.aoa_to_sheet(dailyAoa);
  wsDaily['!cols'] = Array(15).fill({ wch: 16 });

  const wsOrders = XLSX.utils.aoa_to_sheet(ordersAoa);
  wsOrders['!cols'] = [
    { wch: 18 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 42 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 13 },
    { wch: 14 },
  ];

  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
  XLSX.utils.book_append_sheet(wb, wsDaily, 'Daily Breakdown');
  XLSX.utils.book_append_sheet(wb, wsOrders, 'Orders & Bills');

  return { XLSX, workbook: wb };
}

export async function downloadReportExcelWorkbook(
  params: ExcelWorkbookParams & { filename: string },
) {
  const { XLSX, workbook } = await buildReportExcelWorkbook(params);
  XLSX.writeFile(workbook, params.filename);
}

export function formatReportCurrencyShort(paise: number): string {
  return formatINR(paise, { stripZeroDecimals: true });
}
