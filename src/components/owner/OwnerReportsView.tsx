import { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, FileSpreadsheet, X } from 'lucide-react';
import { usePos } from '@/store/posStore';
import {
  addDaysIso,
  buildHistoricalDailySales,
  type HistoricalDailyRecord,
} from '@/data/mockRestaurant';
import {
  formatDisplayDate,
  formatINR,
  formatTime12h,
  getTodayIsoDate,
} from '@/lib/pricing';
import {
  aggregateDailyRange,
  buildDailyReportCsv,
  buildOrdersRegisterCsv,
  downloadReportExcelWorkbook,
  filterOrdersForReportRange,
  formatShortIsoDate,
  getMonthBounds,
} from '@/lib/reports';
import { Button, Panel, StatusBadge, cn } from '@/components/ui/Primitives';

type ReportRange = 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM';
type ExportScope = 'DAY' | 'MONTH' | 'CUSTOM';
type CsvDatasetType = 'SUMMARY' | 'ORDERS';

function formatPctDelta(current: number, previous: number): string {
  if (previous <= 0) return '+0.0%';
  const pct = ((current - previous) / previous) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

function getPrevYearMonth(currentYm: string): string {
  const [y, m] = currentYm.split('-').map(Number);
  if (!y || !m) return currentYm;
  const dt = new Date(y, m - 2, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function OwnerReportsView() {
  const { activeBranch, branchOrders, seedBaselineCleared, notify, setActiveTab, isPinModalOpen } = usePos();

  const todayIso = getTodayIsoDate();
  const yesterdayIso = addDaysIso(todayIso, -1);
  const weekStartIso = addDaysIso(todayIso, -6);
  const currentMonthYm = todayIso.slice(0, 7);
  const prevMonthYm = getPrevYearMonth(currentMonthYm);
  const currentMonthStartIso = `${currentMonthYm}-01`;
  const prevMonthBounds = getMonthBounds(prevMonthYm, todayIso);

  const [range, setRange] = useState<ReportRange>('TODAY');
  const [customStart, setCustomStart] = useState(currentMonthStartIso);
  const [customEnd, setCustomEnd] = useState(todayIso);

  // Export modal asking for Day, Month, or Custom Range (Excel .xlsx & CSV only)
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState<ExportScope>('DAY');
  const [exportCsvDataset, setExportCsvDataset] = useState<CsvDatasetType>('SUMMARY');
  const [exportDay, setExportDay] = useState(todayIso);
  const [exportMonth, setExportMonth] = useState(currentMonthYm);
  const [exportFrom, setExportFrom] = useState(currentMonthStartIso);
  const [exportTo, setExportTo] = useState(todayIso);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isPinModalOpen) return;
      if (e.key === 'Escape' && exportOpen) {
        e.preventDefault();
        setExportOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPinModalOpen, exportOpen]);

  const historicalBaseline = useMemo(
    () => (seedBaselineCleared ? [] : buildHistoricalDailySales(todayIso)),
    [seedBaselineCleared, todayIso],
  );
  const earliestHistoryIso = historicalBaseline[0]?.isoDate ?? todayIso;

  const completed = branchOrders.filter((o) => o.status === 'COMPLETED');

  // Seed baseline representing earlier morning completed orders when demo baseline is active
  const liveSalesPaise = completed.reduce(
    (sum, o) => sum + (o.bill?.totalPaise ?? 0),
    0,
  );
  const earlierShiftCompletedOrders = seedBaselineCleared ? 0 : 24;
  const earlierShiftSalesPaise = seedBaselineCleared
    ? 0
    : 2847600 - (84000 + 31500 + 126000);
  const totalTodaySalesPaise = earlierShiftSalesPaise + liveSalesPaise;
  const totalTodayOrders = earlierShiftCompletedOrders + completed.length;

  const liveByService = {
    DINE_IN: completed.filter((o) => o.serviceType === 'DINE_IN'),
    TAKEAWAY: completed.filter((o) => o.serviceType === 'TAKEAWAY'),
    DELIVERY: completed.filter((o) => o.serviceType === 'DELIVERY'),
  };

  const liveCash = completed
    .flatMap((o) => o.payments)
    .filter((p) => p.method === 'CASH' && p.status === 'SUCCESS')
    .reduce((s, p) => s + p.amountPaise, 0);
  const liveUpi = completed
    .flatMap((o) => o.payments)
    .filter((p) => p.method === 'UPI' && p.status === 'SUCCESS')
    .reduce((s, p) => s + p.amountPaise, 0);
  const liveCard = completed
    .flatMap((o) => o.payments)
    .filter((p) => p.method === 'CARD' && p.status === 'SUCCESS')
    .reduce((s, p) => s + p.amountPaise, 0);
  const liveGstPaise = completed.reduce(
    (s, o) => s + (o.bill ? o.bill.cgstPaise + o.bill.sgstPaise : 0),
    0,
  );

  const todayLiveRefundsPaise =
    (seedBaselineCleared ? 0 : 12000) +
    completed.flatMap((o) => o.refunds).reduce((s, r) => s + r.amountPaise, 0);
  const todayDiscountsPaise =
    (seedBaselineCleared ? 0 : 123000) +
    completed.reduce((s, o) => s + (o.bill?.discountPaise ?? 0), 0);

  const todayRecord: HistoricalDailyRecord = {
    isoDate: todayIso,
    label: formatShortIsoDate(todayIso),
    orders: totalTodayOrders,
    salesPaise: totalTodaySalesPaise,
    dineInOrders: (seedBaselineCleared ? 0 : 15) + liveByService.DINE_IN.length,
    dineInSalesPaise:
      (seedBaselineCleared ? 0 : 1644000) +
      liveByService.DINE_IN.reduce((s, o) => s + (o.bill?.totalPaise ?? 0), 0),
    takeawayOrders: (seedBaselineCleared ? 0 : 6) + liveByService.TAKEAWAY.length,
    takeawaySalesPaise:
      (seedBaselineCleared ? 0 : 619500) +
      liveByService.TAKEAWAY.reduce((s, o) => s + (o.bill?.totalPaise ?? 0), 0),
    deliveryOrders: (seedBaselineCleared ? 0 : 3) + liveByService.DELIVERY.length,
    deliverySalesPaise:
      (seedBaselineCleared ? 0 : 342600) +
      liveByService.DELIVERY.reduce((s, o) => s + (o.bill?.totalPaise ?? 0), 0),
    cashPaise: (seedBaselineCleared ? 0 : 865000 - 31500) + liveCash,
    upiPaise: (seedBaselineCleared ? 0 : 1592600 - 84000) + liveUpi,
    cardPaise: (seedBaselineCleared ? 0 : 390000 - 126000) + liveCard,
    gstPaise: (seedBaselineCleared ? 0 : 124100) + liveGstPaise,
    discountsPaise: todayDiscountsPaise,
  };

  const allDailyRecords = useMemo(
    () => [...historicalBaseline, todayRecord],
    [
      historicalBaseline,
      todayRecord.isoDate,
      todayRecord.orders,
      todayRecord.salesPaise,
      todayRecord.cashPaise,
      todayRecord.upiPaise,
      todayRecord.cardPaise,
      todayRecord.gstPaise,
      todayRecord.discountsPaise,
    ],
  );

  const [activeStartIso, activeEndIso] =
    range === 'TODAY'
      ? [todayIso, todayIso]
      : range === 'WEEK'
        ? [weekStartIso, todayIso]
        : range === 'MONTH'
          ? [currentMonthStartIso, todayIso]
          : [customStart, customEnd];

  const normalizedStart = activeStartIso <= activeEndIso ? activeStartIso : activeEndIso;
  const normalizedEnd = activeStartIso <= activeEndIso ? activeEndIso : activeStartIso;
  const summary = aggregateDailyRange(allDailyRecords, normalizedStart, normalizedEnd, todayIso);

  const isSingleDayView = normalizedStart === normalizedEnd;
  const includesToday = normalizedStart <= todayIso && normalizedEnd >= todayIso;
  const rangeRefundsPaise = includesToday ? todayLiveRefundsPaise : 0;

  const rangeLabelText =
    range === 'TODAY'
      ? 'Today'
      : range === 'WEEK'
        ? '7 Days'
        : range === 'MONTH'
          ? 'This Month'
          : isSingleDayView
            ? formatShortIsoDate(normalizedStart)
            : `${formatShortIsoDate(normalizedStart)} – ${formatShortIsoDate(normalizedEnd)}`;

  const currentMonthTitle = getMonthBounds(currentMonthYm, todayIso).label;
  const headerSubtitle =
    range === 'TODAY'
      ? `Today · ${formatDisplayDate()} · Compared with ${formatShortIsoDate(yesterdayIso)}`
      : range === 'WEEK'
        ? `Last 7 days · ${formatShortIsoDate(weekStartIso)} – ${formatDisplayDate()}`
        : range === 'MONTH'
          ? `${currentMonthTitle} MTD · 01 – ${formatDisplayDate()}`
          : isSingleDayView
            ? `Selected day · ${formatShortIsoDate(normalizedStart)}`
            : `Custom range · ${formatShortIsoDate(normalizedStart)} – ${formatShortIsoDate(normalizedEnd)}`;

  const chartTitle = isSingleDayView
    ? `Hourly sales · ${rangeLabelText}`
    : `Sales breakdown · ${rangeLabelText}`;

  const chartSubtitle = isSingleDayView
    ? `${normalizedStart === todayIso ? '8 AM – Live' : '11 AM – 9 PM'} · ${activeBranch.currencyCode} · Net of bill discounts, before refunds`
    : `${formatShortIsoDate(normalizedStart)} – ${formatShortIsoDate(normalizedEnd)} · ${activeBranch.currencyCode} · Net of bill discounts, before refunds`;

  const aovPaise = summary.orders > 0 ? Math.round(summary.salesPaise / summary.orders) : 0;
  const prevAovPaise =
    summary.prevOrders > 0 ? Math.round(summary.prevSalesPaise / summary.prevOrders) : 0;

  const collectedTotal = summary.cashPaise + summary.upiPaise + summary.cardPaise;
  const maxSales = Math.max(
    ...summary.bars.map((b) => b.salesPaise),
    isSingleDayView ? 700000 : 3000000,
  );

  // Aggregate Top 5 Dishes Today
  const earlierDishBaseline: Array<{ name: string; qty: number; revenuePaise: number }> =
    seedBaselineCleared
      ? []
      : [
          { name: 'Butter Naan', qty: 34, revenuePaise: 221000 },
          { name: '24-Hour Dal Makhani', qty: 18, revenuePaise: 576000 },
          { name: 'Chicken Tikka Masala', qty: 15, revenuePaise: 630000 },
          { name: 'Paneer Tikka', qty: 14, revenuePaise: 406000 },
          { name: 'Masala Chai', qty: 22, revenuePaise: 154000 },
        ];
  const dishMap = new Map<string, { name: string; qty: number; revenuePaise: number }>();
  for (const base of earlierDishBaseline) {
    dishMap.set(base.name, { ...base });
  }
  for (const ord of completed) {
    for (const item of ord.items) {
      if (item.state === 'CANCELLED') continue;
      const prev = dishMap.get(item.itemName);
      dishMap.set(item.itemName, {
        name: item.itemName,
        qty: Number(((prev?.qty ?? 0) + item.qty).toFixed(2)),
        revenuePaise: (prev?.revenuePaise ?? 0) + item.lineTotalPaise,
      });
    }
  }
  const topDishes = Array.from(dishMap.values())
    .sort((a, b) => b.revenuePaise - a.revenuePaise)
    .slice(0, 5);
  const maxDishRevenue = Math.max(...topDishes.map((d) => d.revenuePaise), 1);

  const cancelledItemsAudit = branchOrders.flatMap((o) =>
    o.items
      .filter((i) => i.state === 'CANCELLED')
      .map((i) => ({
        id: `${o.id}-${i.id}`,
        orderNumber: o.orderNumber,
        context: o.tableCode ?? o.customerLabel ?? o.serviceType,
        itemName: i.itemName,
        qty: i.qty,
        reason: i.cancellationReason ?? 'No reason recorded',
        time: i.cancelledAt ?? o.openedAt,
      })),
  );
  const discountedOrdersAudit = branchOrders
    .filter((o) => (o.bill?.discountPaise ?? 0) > 0 || Boolean(o.discount))
    .map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      context: o.tableCode ?? o.customerLabel ?? o.serviceType,
      billNumber: o.bill?.billNumber,
      discountLabel:
        o.discount?.type === 'PERCENT'
          ? `${o.discount.value}%`
          : formatINR(o.bill?.discountPaise ?? o.discount?.value ?? 0),
      discountPaise: o.bill?.discountPaise ?? 0,
      reason: o.bill?.invoiceNumber ? `Invoice ${o.bill.invoiceNumber}` : 'Order concession',
      actor: o.openedBy,
    }));

  // Export modal resolved scope
  const exportBounds =
    exportScope === 'DAY'
      ? { startIso: exportDay, endIso: exportDay, label: formatShortIsoDate(exportDay), slug: exportDay }
      : exportScope === 'MONTH'
        ? (() => {
            const b = getMonthBounds(exportMonth, todayIso);
            return { startIso: b.startIso, endIso: b.endIso, label: b.label, slug: exportMonth };
          })()
        : {
            startIso: exportFrom <= exportTo ? exportFrom : exportTo,
            endIso: exportFrom <= exportTo ? exportTo : exportFrom,
            label: `${formatShortIsoDate(exportFrom <= exportTo ? exportFrom : exportTo)} to ${formatShortIsoDate(exportFrom <= exportTo ? exportTo : exportFrom)}`,
            slug: `${exportFrom <= exportTo ? exportFrom : exportTo}_to_${exportFrom <= exportTo ? exportTo : exportFrom}`,
          };

  const exportSummary = aggregateDailyRange(
    allDailyRecords,
    exportBounds.startIso,
    exportBounds.endIso,
    todayIso,
  );
  const exportOrders = filterOrdersForReportRange(
    branchOrders,
    exportBounds.startIso,
    exportBounds.endIso,
  );
  const exportIncludesToday =
    exportBounds.startIso <= todayIso && exportBounds.endIso >= todayIso;
  const exportRefundsPaise = exportIncludesToday ? todayLiveRefundsPaise : 0;

  function openExportDialog() {
    setExportDay(normalizedStart);
    setExportFrom(normalizedStart);
    setExportTo(normalizedEnd);
    setExportMonth(currentMonthYm);
    setExportScope(isSingleDayView ? 'DAY' : 'CUSTOM');
    setExportOpen(true);
  }

  function getExportCitySlug(): string {
    return (activeBranch.city || activeBranch.branchName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
  }

  function handleDownloadExportCsv() {
    const csv =
      exportCsvDataset === 'ORDERS'
        ? buildOrdersRegisterCsv(exportOrders, activeBranch)
        : buildDailyReportCsv(exportSummary, exportBounds.label);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = exportCsvDataset === 'ORDERS' ? 'orders-bills' : 'daily-summary';
    a.download = `appellopos-${getExportCitySlug()}-${suffix}-${exportBounds.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
    notify(
      'success',
      `Exported ${exportCsvDataset === 'ORDERS' ? 'Orders & Bills' : 'Daily Summary'} CSV for ${exportBounds.label}.`,
    );
  }

  async function handleDownloadExportExcel() {
    await downloadReportExcelWorkbook({
      summary: exportSummary,
      orders: exportOrders,
      branch: activeBranch,
      refundsPaise: exportRefundsPaise,
      periodLabel: exportBounds.label,
      filename: `appellopos-report-${getExportCitySlug()}-${exportBounds.slug}.xlsx`,
    });
    setExportOpen(false);
    notify('success', `Exported 3-sheet Excel workbook for ${exportBounds.label}.`);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#0B0F19]">Reports</h1>
          <p className="mt-1 text-[12px] text-[#475569]">{headerSubtitle}</p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="flex rounded-[6px] border border-[#E2E7EF] bg-white p-0.5">
            {(['TODAY', 'WEEK', 'MONTH', 'CUSTOM'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={cn(
                  'min-h-[34px] rounded-[4px] px-3 text-[12px]',
                  range === r
                    ? 'bg-[#014BAA] font-bold text-white'
                    : 'font-medium text-[#475569] hover:text-[#0B0F19]',
                )}
              >
                {r === 'TODAY'
                  ? 'Today'
                  : r === 'WEEK'
                    ? '7 Days'
                    : r === 'MONTH'
                      ? 'This Month'
                      : 'Custom'}
              </button>
            ))}
          </div>

          <Button variant="secondary" size="sm" onClick={openExportDialog}>
            <Download className="h-3.5 w-3.5" /> Export
          </Button>
        </div>
      </div>

      {/* Custom Day / Date Range Picker Bar */}
      {range === 'CUSTOM' ? (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E2E7EF] bg-white px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B0F19]">
              <Calendar className="h-3.5 w-3.5 text-[#014BAA]" />
              Date range
            </span>
            <label className="flex items-center gap-1.5 text-[#475569]">
              From
              <input
                type="date"
                value={customStart}
                min={earliestHistoryIso}
                max={todayIso}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  setCustomStart(val);
                  if (val > customEnd) setCustomEnd(val);
                }}
                className="h-[34px] rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-2.5 font-mono text-[12px] text-[#0B0F19] focus:border-[#014BAA] focus:bg-white focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[#475569]">
              To
              <input
                type="date"
                value={customEnd}
                min={earliestHistoryIso}
                max={todayIso}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  setCustomEnd(val);
                  if (val < customStart) setCustomStart(val);
                }}
                className="h-[34px] rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-2.5 font-mono text-[12px] text-[#0B0F19] focus:border-[#014BAA] focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCustomEnd(customStart)}
              className={cn(
                'rounded-[6px] border px-2.5 py-1 text-[11px] font-semibold',
                isSingleDayView
                  ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                  : 'border-[#E2E7EF] bg-[#FAFBFC] text-[#475569] hover:text-[#0B0F19]',
              )}
            >
              Single day
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomStart(yesterdayIso);
                setCustomEnd(yesterdayIso);
              }}
              className="rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:text-[#0B0F19]"
            >
              Yesterday ({formatShortIsoDate(yesterdayIso)})
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomStart(prevMonthBounds.startIso);
                setCustomEnd(prevMonthBounds.endIso);
              }}
              className="rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:text-[#0B0F19]"
            >
              {prevMonthBounds.label.split(' ')[0]} {prevMonthBounds.label.split(' ')[1]}
            </button>
          </div>
        </div>
      ) : null}

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Panel className="p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
            COMPLETED SALES
          </p>
          <p className="mt-2 font-mono text-[32px] font-bold tabular-nums text-[#0B0F19]">
            {formatINR(summary.salesPaise, { stripZeroDecimals: true })}
          </p>
          <p className="mt-1 text-[12px] font-medium text-[#187650]">
            {summary.prevSalesPaise > 0
              ? `${formatPctDelta(summary.salesPaise, summary.prevSalesPaise)} · ${summary.prevLabel} ${formatINR(summary.prevSalesPaise, { stripZeroDecimals: true })}`
              : `${summary.matchedDays.length} ${summary.matchedDays.length === 1 ? 'day' : 'days'} selected`}
          </p>
        </Panel>

        <Panel className="p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
            COMPLETED ORDERS
          </p>
          <p className="mt-2 font-mono text-[32px] font-bold tabular-nums text-[#0B0F19]">
            {summary.orders}
          </p>
          <p className="mt-1 text-[12px] font-medium text-[#187650]">
            {summary.prevOrders > 0
              ? `${formatPctDelta(summary.orders, summary.prevOrders)} · ${summary.prevLabel} ${summary.prevOrders}`
              : `${summary.dineInOrders} dine-in · ${summary.takeawayOrders + summary.deliveryOrders} off-premise`}
          </p>
        </Panel>

        <Panel className="p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
            AVERAGE ORDER VALUE
          </p>
          <p className="mt-2 font-mono text-[32px] font-bold tabular-nums text-[#0B0F19]">
            {formatINR(aovPaise)}
          </p>
          <p className="mt-1 text-[12px] font-medium text-[#187650]">
            {prevAovPaise > 0
              ? `${formatPctDelta(aovPaise, prevAovPaise)} · ${summary.prevLabel} ${formatINR(prevAovPaise)}`
              : `${activeBranch.currencyCode} · Completed bills`}
          </p>
        </Panel>
      </div>

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* Dynamic Sales Bar Chart */}
          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-bold text-[#0B0F19]">{chartTitle}</h2>
                <p className="mt-0.5 text-[12px] text-[#475569]">{chartSubtitle}</p>
              </div>
              <StatusBadge tone="blue">
                {rangeLabelText} · {formatINR(summary.salesPaise, { stripZeroDecimals: true })}
              </StatusBadge>
            </div>

            {summary.bars.length === 0 || summary.salesPaise === 0 ? (
              <div className="mt-6 flex h-[180px] items-center justify-center rounded-[8px] border border-dashed border-[#E2E7EF] text-[13px] text-[#667085]">
                No completed sales recorded for this date range.
              </div>
            ) : (
              <div
                className="mt-6 grid items-end gap-3 pt-4"
                style={{
                  height: 220,
                  gridTemplateColumns: `repeat(${summary.bars.length}, minmax(0, 1fr))`,
                }}
              >
                {summary.bars.map((bar) => {
                  const pct = Math.max(12, Math.round((bar.salesPaise / maxSales) * 100));
                  return (
                    <div
                      key={bar.label}
                      className="flex h-full flex-col items-center justify-end gap-2"
                    >
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-[#475569]">
                        ₹{(bar.salesPaise / 100000).toFixed(1)}k
                      </span>
                      <div
                        className={cn(
                          'w-full max-w-[54px] rounded-t-[6px] transition-all',
                          bar.isCurrent ? 'bg-[#014BAA]' : 'bg-[#C6D9F2] hover:bg-[#93B8F2]',
                        )}
                        style={{ height: `${pct}%` }}
                      />
                      <span
                        className={cn(
                          'truncate text-center text-[11px]',
                          bar.isCurrent ? 'font-bold text-[#014BAA]' : 'text-[#667085]',
                        )}
                      >
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* By Order Type */}
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-[#0B0F19]">
                By order type · {rangeLabelText}
              </h2>
              <span className="text-[12px] text-[#667085]">
                {includesToday ? 'Live updates when bills settle' : 'Historical breakdown'}
              </span>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E2E7EF] text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                    <th className="py-2.5 pr-3">SERVICE</th>
                    <th className="py-2.5 px-3">SHARE</th>
                    <th className="py-2.5 px-3 text-right">ORDERS</th>
                    <th className="py-2.5 pl-3 text-right">SALES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E7EF] text-[13px]">
                  {summary.orderTypes.map((row) => {
                    const sharePct =
                      summary.salesPaise > 0
                        ? Math.round((row.sales / summary.salesPaise) * 100)
                        : 0;
                    return (
                      <tr key={row.name}>
                        <td className="py-3 pr-3 font-semibold text-[#0B0F19]">{row.name}</td>
                        <td className="py-3 px-3 w-[160px]">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F1F5F9]">
                              <div
                                className="h-full rounded-full bg-[#014BAA]"
                                style={{ width: `${row.sales > 0 ? Math.max(4, sharePct) : 0}%` }}
                              />
                            </div>
                            <span className="w-8 text-right font-mono text-[11px] text-[#667085] tabular-nums">
                              {sharePct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569]">
                          {row.orders}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono font-semibold tabular-nums text-[#0B0F19]">
                          {formatINR(row.sales, { stripZeroDecimals: true })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        {/* Right Column: Collections + Discounts & Refunds */}
        <div className="space-y-4">
          <Panel className="p-5">
            <h2 className="text-[17px] font-bold text-[#0B0F19]">
              Collections · {rangeLabelText}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#475569]">
              Successful payment records · Before refunds
            </p>
            <div className="mt-4 space-y-2.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#475569]">Cash</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(summary.cashPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">UPI</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(summary.upiPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Card</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(summary.cardPaise)}
                </span>
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between border-t border-[#E2E7EF] pt-3">
              <span className="text-[15px] font-bold text-[#0B0F19]">Collected</span>
              <span className="font-mono text-[20px] font-bold tabular-nums text-[#0B0F19]">
                {formatINR(collectedTotal)}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[#E2E7EF] pt-2.5 text-[12px]">
              <span className="text-[#475569]">
                GST collected
                {range === 'TODAY'
                  ? ` (${activeBranch.taxConfig.gstRegistered ? `${((activeBranch.taxConfig.cgstRateBps + activeBranch.taxConfig.sgstRateBps) / 100).toFixed(0)}%` : 'Off for new'})`
                  : ''}
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#0B0F19]">
                {formatINR(summary.gstPaise)}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-[#667085]">
              Cash · {Math.round((summary.cashPaise / Math.max(1, collectedTotal)) * 100)}% · UPI ·{' '}
              {Math.round((summary.upiPaise / Math.max(1, collectedTotal)) * 100)}% · Card ·{' '}
              {Math.round((summary.cardPaise / Math.max(1, collectedTotal)) * 100)}%
            </p>
          </Panel>

          <Panel className="p-5">
            <h2 className="text-[17px] font-bold text-[#0B0F19]">Discounts &amp; refunds</h2>
            <div className="mt-4 space-y-2.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#475569]">Bill discounts</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(summary.discountsPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Owner refunds</span>
                <span className="font-mono font-semibold tabular-nums text-[#B42318]">
                  {formatINR(rangeRefundsPaise)}
                </span>
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between border-t border-[#E2E7EF] pt-3">
              <span className="text-[14px] font-bold text-[#0B0F19]">Net after refunds</span>
              <span className="font-mono text-[20px] font-bold tabular-nums text-[#187650]">
                {formatINR(collectedTotal - rangeRefundsPaise)}
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="no-print mt-4 w-full"
              onClick={() => setActiveTab('ORDERS')}
            >
              View refund register in Orders
            </Button>
          </Panel>
        </div>
      </div>

      {/* Top 5 Dishes Today & Cancellations/Discounts Audit */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[16px] font-bold text-[#0B0F19]">Top 5 dishes today</h2>
              <p className="mt-0.5 text-[12px] text-[#667085]">
                Ranked by completed sales revenue · live updates
              </p>
            </div>
            <StatusBadge tone="blue">Top sellers</StatusBadge>
          </div>

          <div className="mt-4 space-y-3">
            {topDishes.length === 0 ? (
              <div className="rounded-[8px] border border-dashed border-[#E2E7EF] p-5 text-center text-[12px] text-[#667085]">
                No completed dish sales recorded today yet.
              </div>
            ) : (
              topDishes.map((dish, idx) => {
                const barPct = Math.max(10, Math.round((dish.revenuePaise / maxDishRevenue) * 100));
                return (
                  <div key={dish.name} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="font-semibold text-[#0B0F19]">
                        <span className="mr-2 font-mono text-[11px] text-[#667085]">#{idx + 1}</span>
                        {dish.name}
                      </span>
                      <span className="shrink-0 font-mono text-[12px] font-bold tabular-nums text-[#0B0F19]">
                        {dish.qty} sold · {formatINR(dish.revenuePaise, { stripZeroDecimals: true })}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className="h-full rounded-full bg-[#014BAA]"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[16px] font-bold text-[#0B0F19]">
                Cancellations &amp; discounts audit
              </h2>
              <p className="mt-0.5 text-[12px] text-[#667085]">
                Sent KOT voids and bill concessions logged for{' '}
                {activeBranch.city || activeBranch.branchName}
              </p>
            </div>
            <StatusBadge
              tone={
                cancelledItemsAudit.length + discountedOrdersAudit.length > 0 ? 'amber' : 'green'
              }
            >
              {(() => {
                const count = cancelledItemsAudit.length + discountedOrdersAudit.length;
                return `${count} ${count === 1 ? 'event' : 'events'}`;
              })()}
            </StatusBadge>
          </div>

          <div className="mt-4 space-y-2.5">
            {cancelledItemsAudit.length === 0 && discountedOrdersAudit.length === 0 ? (
              <div className="rounded-[8px] border border-dashed border-[#E2E7EF] p-5 text-center text-[12px] text-[#667085]">
                No cancelled KOT lines or bill discounts recorded in today’s live orders yet.
              </div>
            ) : (
              <>
                {cancelledItemsAudit.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 rounded-[8px] border border-[#F8D0C8] bg-[#FFF0ED]/50 px-3.5 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#B42318]">
                        Void · {entry.qty} × {entry.itemName} (#{entry.orderNumber} · {entry.context})
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#475569]">Reason: {entry.reason}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#667085]">
                      {formatTime12h(entry.time)}
                    </span>
                  </div>
                ))}
                {discountedOrdersAudit.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 rounded-[8px] border border-[#F7DFB9] bg-[#FFF5E5]/50 px-3.5 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#9B5A0A]">
                        Discount {entry.discountLabel} · #{entry.orderNumber} ({entry.context})
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#475569]">
                        By {entry.actor} · {entry.reason}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[12px] font-bold text-[#9B5A0A]">
                      {entry.discountPaise > 0
                        ? `−${formatINR(entry.discountPaise)}`
                        : entry.discountLabel}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </Panel>
      </div>

      {/* Export Dialog: Day, Month, or Custom Range */}
      {exportOpen ? (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Export sales report"
        >
          <div className="w-full max-w-[460px] rounded-[12px] border border-[#E2E7EF] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-bold text-[#0B0F19]">Export report</h2>
                <p className="mt-0.5 text-[12px] text-[#475569]">
                  Choose a single day, full month, or custom date range to export.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="rounded p-1 hover:bg-[#F6F8FB]"
                aria-label="Close export modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-[8px] border border-[#E2E7EF] bg-[#FAFBFC] p-1">
              {(
                [
                  { id: 'DAY', label: 'Single Day' },
                  { id: 'MONTH', label: 'Month' },
                  { id: 'CUSTOM', label: 'Custom Range' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setExportScope(tab.id)}
                  className={cn(
                    'min-h-[36px] rounded-[6px] text-[12px] font-semibold transition-colors',
                    exportScope === tab.id
                      ? 'bg-[#014BAA] text-white'
                      : 'text-[#475569] hover:text-[#0B0F19]',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              {exportScope === 'DAY' ? (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Select day
                  </label>
                  <input
                    type="date"
                    value={exportDay}
                    min={earliestHistoryIso}
                    max={todayIso}
                    onChange={(e) => e.target.value && setExportDay(e.target.value)}
                    className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] bg-white px-3 font-mono text-[13px] text-[#0B0F19] focus:border-[#014BAA] focus:outline-none"
                  />
                </div>
              ) : null}

              {exportScope === 'MONTH' ? (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Select month
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="month"
                      value={exportMonth}
                      min={earliestHistoryIso.slice(0, 7)}
                      max={currentMonthYm}
                      onChange={(e) => e.target.value && setExportMonth(e.target.value)}
                      className="h-[42px] flex-1 rounded-[6px] border border-[#E2E7EF] bg-white px-3 font-mono text-[13px] text-[#0B0F19] focus:border-[#014BAA] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setExportMonth(currentMonthYm)}
                      className={cn(
                        'h-[42px] rounded-[6px] border px-3 text-[12px] font-semibold',
                        exportMonth === currentMonthYm
                          ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                          : 'border-[#E2E7EF] bg-white text-[#475569]',
                      )}
                    >
                      This mo
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportMonth(prevMonthYm)}
                      className={cn(
                        'h-[42px] rounded-[6px] border px-3 text-[12px] font-semibold',
                        exportMonth === prevMonthYm
                          ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                          : 'border-[#E2E7EF] bg-white text-[#475569]',
                      )}
                    >
                      Prev mo
                    </button>
                  </div>
                </div>
              ) : null}

              {exportScope === 'CUSTOM' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      From date
                    </label>
                    <input
                      type="date"
                      value={exportFrom}
                      min={earliestHistoryIso}
                      max={todayIso}
                      onChange={(e) => e.target.value && setExportFrom(e.target.value)}
                      className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] bg-white px-3 font-mono text-[13px] text-[#0B0F19] focus:border-[#014BAA] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      To date
                    </label>
                    <input
                      type="date"
                      value={exportTo}
                      min={earliestHistoryIso}
                      max={todayIso}
                      onChange={(e) => e.target.value && setExportTo(e.target.value)}
                      className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] bg-white px-3 font-mono text-[13px] text-[#0B0F19] focus:border-[#014BAA] focus:outline-none"
                    />
                  </div>
                </div>
              ) : null}

              <div className="rounded-[8px] border border-[#E2E7EF] bg-[#F6F8FB] p-3.5 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-[#475569]">Export period</span>
                  <span className="font-semibold text-[#0B0F19]">{exportBounds.label}</span>
                </div>
                <div className="mt-1.5 flex justify-between">
                  <span className="text-[#475569]">Summary · Orders matched</span>
                  <span className="font-mono font-semibold text-[#0B0F19]">
                    {exportSummary.orders} ({exportSummary.matchedDays.length}d) · {exportOrders.length} itemized bills
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between border-t border-[#E2E7EF] pt-1.5">
                  <span className="font-semibold text-[#0B0F19]">Total sales</span>
                  <span className="font-mono font-bold text-[#014BAA]">
                    {formatINR(exportSummary.salesPaise)}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    CSV format table
                  </span>
                  <span className="text-[10.5px] text-[#667085]">
                    Excel includes all 3 sheets automatically
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'SUMMARY', label: 'Daily Summary' },
                      { id: 'ORDERS', label: 'Orders & Bills' },
                    ] as const
                  ).map((ds) => (
                    <button
                      key={ds.id}
                      type="button"
                      onClick={() => setExportCsvDataset(ds.id)}
                      className={cn(
                        'min-h-[34px] rounded-[6px] border text-[12px] font-semibold transition-colors',
                        exportCsvDataset === ds.id
                          ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                          : 'border-[#E2E7EF] bg-white text-[#475569] hover:text-[#0B0F19]',
                      )}
                    >
                      {ds.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setExportOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="secondary"
                disabled={
                  exportCsvDataset === 'ORDERS'
                    ? exportOrders.length === 0
                    : exportSummary.matchedDays.length === 0
                }
                onClick={handleDownloadExportCsv}
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </Button>
              <Button
                disabled={exportSummary.matchedDays.length === 0 && exportOrders.length === 0}
                onClick={() => void handleDownloadExportExcel()}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel (.xlsx)
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
