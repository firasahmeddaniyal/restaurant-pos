import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { usePos } from '@/store/posStore';
import { isEditableElement, useSlashSearchShortcut } from '@/lib/keyboard';
import {
  calculateOrderPricing,
  calculatePaymentSummary,
  formatDisplayDate,
  formatINR,
  formatTime12h,
} from '@/lib/pricing';
import { Button, Panel, StatusBadge, cn } from '@/components/ui/Primitives';
import type { OrderStatus, PaymentRecord } from '@/types/pos';

type OrderFilter = 'ALL' | OrderStatus;

function formatPaymentMethod(method: PaymentRecord['method']): string {
  if (method === 'CASH') return 'Cash';
  if (method === 'UPI') return 'UPI';
  return 'Card';
}

function getOrderPaymentBadge(payments: PaymentRecord[]): string | null {
  const settled = payments.filter((p) => p.status === 'SUCCESS');
  if (settled.length === 0) return null;
  const uniqueMethods = Array.from(new Set(settled.map((p) => p.method)));
  return uniqueMethods.length > 1 ? 'Split' : formatPaymentMethod(uniqueMethods[0]);
}

export function OrdersView() {
  const {
    activeBranch,
    branchOrders,
    currentUser,
    selectOrder,
    recordOwnerRefund,
    isPinModalOpen,
  } = usePos();

  const searchInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [search, setSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(branchOrders[3]?.id ?? branchOrders[0]?.id ?? '');

  const orderSearchProps = useSlashSearchShortcut(searchInputRef, search, setSearch, isPinModalOpen);

  // Owner refund controls
  const [refundType, setRefundType] = useState<'PARTIAL' | 'FULL'>('PARTIAL');
  const [refundRupees, setRefundRupees] = useState('120');
  const [refundReason, setRefundReason] = useState('Incorrect item charged');

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchOrders.filter((o) => {
      if (filter !== 'ALL' && o.status !== filter) return false;
      if (!q) return true;
      return (
        String(o.orderNumber).includes(q) ||
        (o.tableCode ?? '').toLowerCase().includes(q) ||
        (o.customerLabel ?? '').toLowerCase().includes(q) ||
        (o.bill?.billNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [branchOrders, filter, search]);

  const selectedOrder =
    branchOrders.find((o) => o.id === selectedOrderId) ?? filteredOrders[0] ?? null;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isPinModalOpen) return;
      if (isEditableElement(document.activeElement)) return;
      if (filteredOrders.length === 0) return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const curIdx = filteredOrders.findIndex((o) => o.id === selectedOrder?.id);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          curIdx < 0
            ? 0
            : (curIdx + delta + filteredOrders.length) % filteredOrders.length;
        setSelectedOrderId(filteredOrders[nextIdx].id);
        return;
      }

      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (
        e.key === 'Enter' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        tag !== 'BUTTON' &&
        tag !== 'A' &&
        selectedOrder
      ) {
        e.preventDefault();
        selectOrder(selectedOrder.id, selectedOrder.status === 'OPEN' ? 'MENU' : 'BILLING');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPinModalOpen, filteredOrders, selectedOrder, selectOrder]);

  const selectedPricing = selectedOrder
    ? calculateOrderPricing(selectedOrder.items, selectedOrder.discount, activeBranch.taxConfig)
    : null;

  const selectedPaymentSummary =
    selectedOrder && selectedOrder.bill
      ? calculatePaymentSummary(
          selectedOrder.bill.totalPaise,
          selectedOrder.payments,
          selectedOrder.refunds,
        )
      : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[24px] font-bold tracking-tight text-[#0B0F19]">Orders</h1>
        <p className="mt-1 text-[12px] text-[#475569]">
          Operational history · {formatDisplayDate()}
        </p>
      </div>

      {/* Search + Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[260px] flex-1 max-w-[440px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            {...orderSearchProps}
            placeholder="Search order, bill, table or customer…"
            className="h-[44px] w-full rounded-[8px] border border-[#E2E7EF] bg-white pl-10 pr-4 text-[13px] focus:border-[#014BAA] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'ALL', label: `All · ${branchOrders.length}` },
              {
                id: 'OPEN',
                label: `Open · ${branchOrders.filter((o) => o.status === 'OPEN').length}`,
              },
              {
                id: 'AWAITING_PAYMENT',
                label: `Awaiting payment · ${branchOrders.filter((o) => o.status === 'AWAITING_PAYMENT').length}`,
              },
              {
                id: 'COMPLETED',
                label: `Completed · ${branchOrders.filter((o) => o.status === 'COMPLETED').length}`,
              },
              {
                id: 'CANCELLED',
                label: `Cancelled · ${branchOrders.filter((o) => o.status === 'CANCELLED').length}`,
              },
            ] as Array<{ id: OrderFilter; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={cn(
                'min-h-[38px] rounded-[6px] px-3 text-[12px]',
                filter === t.id
                  ? 'bg-[#014BAA] font-bold text-white'
                  : 'border border-[#E2E7EF] bg-white font-medium text-[#0B0F19] hover:bg-[#F6F8FB]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Ledger + Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Panel className="p-5">
            <h2 className="text-[17px] font-bold text-[#0B0F19]">Service ledger</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E2E7EF] text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                    <th className="py-2.5 pr-3">ORDER / TIME</th>
                    <th className="py-2.5 px-3">CONTEXT</th>
                    <th className="py-2.5 px-3">STATUS</th>
                    <th className="py-2.5 px-3 text-right">TOTAL</th>
                    <th className="py-2.5 pl-3 text-right">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E7EF] text-[12px]">
                  {filteredOrders.map((order) => {
                    const pricing = calculateOrderPricing(
                      order.items,
                      order.discount,
                      activeBranch.taxConfig,
                    );
                    const total = order.bill ? order.bill.totalPaise : pricing.totalPaise;
                    const isSelected = selectedOrder?.id === order.id;
                    const paymentBadge = getOrderPaymentBadge(order.payments);

                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          isSelected ? 'bg-[#EDF4FF]/60' : 'hover:bg-[#F6F8FB]',
                        )}
                      >
                        <td className="py-3 pr-3 font-mono font-semibold text-[#0B0F19]">
                          #{order.orderNumber} · {formatTime12h(order.openedAt)}
                        </td>
                        <td className="py-3 px-3 text-[#475569]">
                          {order.serviceType === 'DINE_IN'
                            ? `${order.tableCode} · Dine-in`
                            : `${order.customerLabel ?? 'Guest'} · ${order.serviceType === 'TAKEAWAY' ? 'Takeaway' : 'Delivery'}`}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge
                              tone={
                                order.status === 'COMPLETED'
                                  ? 'green'
                                  : order.status === 'AWAITING_PAYMENT'
                                    ? 'amber'
                                    : order.status === 'CANCELLED'
                                      ? 'neutral'
                                      : 'blue'
                              }
                            >
                              {order.status === 'OPEN'
                                ? 'Open'
                                : order.status === 'AWAITING_PAYMENT'
                                  ? 'Awaiting payment'
                                  : order.status === 'COMPLETED'
                                    ? 'Completed'
                                    : 'Cancelled'}
                            </StatusBadge>
                            {paymentBadge ? (
                              <span className="rounded-[5px] border border-[#E2E7EF] bg-[#F6F8FB] px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                                {paymentBadge}
                              </span>
                            ) : null}
                            {order.refunds.length > 0 ? (
                              <span className="rounded-[5px] border border-[#F8D0C8] bg-[#FFF0ED] px-1.5 py-0.5 text-[10px] font-semibold text-[#B42318]">
                                Refunded
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                          {formatINR(total)}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              selectOrder(
                                order.id,
                                order.status === 'OPEN' ? 'MENU' : 'BILLING',
                              );
                            }}
                            className="font-semibold text-[#014BAA] hover:underline"
                          >
                            {order.status === 'COMPLETED'
                              ? 'Receipt →'
                              : order.status === 'AWAITING_PAYMENT'
                                ? 'Collect →'
                                : order.status === 'CANCELLED'
                                  ? 'Detail →'
                                  : 'Resume →'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        {/* Right: Order Inspector + Owner-Only Refund */}
        {selectedOrder && selectedPricing ? (
          <div className="space-y-4">
            <Panel className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[17px] font-bold text-[#0B0F19]">
                  #{selectedOrder.orderNumber} ·{' '}
                  {selectedOrder.tableCode ?? selectedOrder.customerLabel ?? 'Order'}
                </h2>
                <StatusBadge
                  tone={
                    selectedOrder.status === 'COMPLETED'
                      ? 'green'
                      : selectedOrder.status === 'AWAITING_PAYMENT'
                        ? 'amber'
                        : 'blue'
                  }
                >
                  {selectedOrder.status.replace('_', ' ')}
                </StatusBadge>
              </div>

              <div className="mt-4 space-y-2.5 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-[#475569]">Created by</span>
                  <span className="font-semibold text-[#0B0F19]">
                    {selectedOrder.openedBy.split(' ')[0]} · {formatTime12h(selectedOrder.openedAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">Kitchen</span>
                  <span className="font-semibold text-[#0B0F19]">
                    {selectedOrder.nextKotSequence > 1
                      ? `KOT ${String(selectedOrder.nextKotSequence - 1).padStart(2, '0')} dispatched`
                      : activeBranch.kotEnabled === false
                        ? 'Direct billing (no KOT)'
                        : 'Not sent'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">Bill</span>
                  <span className="font-mono font-semibold text-[#0B0F19]">
                    {selectedOrder.bill ? selectedOrder.bill.billNumber : 'Not generated'}
                  </span>
                </div>
              </div>

              {/* Ordered Dishes Breakdown */}
              <div className="mt-4 border-t border-[#E2E7EF] pt-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#667085]">
                    Items ({selectedOrder.items.filter((i) => i.state !== 'CANCELLED').reduce((s, i) => s + i.qty, 0)})
                  </h3>
                </div>
                <div className="max-h-[180px] space-y-1.5 overflow-y-auto text-[12px]">
                  {selectedOrder.items.map((item) => {
                    const isVoid = item.state === 'CANCELLED';
                    return (
                      <div key={item.id} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={cn(
                              isVoid ? 'text-[#B42318] line-through opacity-75' : 'text-[#0B0F19]',
                            )}
                          >
                            {item.qty} × {item.itemName}
                            {item.variantName ? ` (${item.variantName})` : ''}
                          </span>
                          {isVoid && item.cancellationReason ? (
                            <p className="text-[10px] text-[#B42318]">
                              Cancelled · {item.cancellationReason}
                            </p>
                          ) : null}
                        </div>
                        <span
                          className={cn(
                            'shrink-0 font-mono tabular-nums',
                            isVoid ? 'text-[#B42318] line-through opacity-75' : 'font-semibold text-[#0B0F19]',
                          )}
                        >
                          {formatINR(item.lineTotalPaise, { stripZeroDecimals: true })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex items-baseline justify-between border-t border-[#E2E7EF] pt-4">
                <div>
                  <span className="text-[15px] font-bold text-[#0B0F19]">
                    {selectedOrder.bill ? 'Bill total' : 'Current total'}
                  </span>
                  {!selectedOrder.bill && selectedPricing.totalTaxPaise > 0 ? (
                    <p className="text-[11px] text-[#667085]">
                      Incl. {formatINR(selectedPricing.totalTaxPaise, { stripZeroDecimals: true })} GST
                    </p>
                  ) : null}
                </div>
                <span className="font-mono text-[20px] font-bold tabular-nums text-[#0B0F19]">
                  {formatINR(
                    selectedOrder.bill ? selectedOrder.bill.totalPaise : selectedPricing.totalPaise,
                  )}
                </span>
              </div>

              {selectedOrder.payments.length > 0 || selectedOrder.refunds.length > 0 ? (
                <div className="mt-4 border-t border-[#E2E7EF] pt-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#667085]">
                      Payments
                    </h3>
                    {selectedPaymentSummary ? (
                      <span className="font-mono text-[11px] font-semibold text-[#187650]">
                        Net {formatINR(selectedPaymentSummary.collectedPaise - selectedPaymentSummary.refundedPaise)}
                      </span>
                    ) : null}
                  </div>
                  <div className="space-y-1.5 text-[12px]">
                    {selectedOrder.payments.map((payment) => (
                      <div key={payment.id} className="flex items-center justify-between gap-2">
                        <span className="text-[#475569]">
                          {formatPaymentMethod(payment.method)} · {formatTime12h(payment.createdAt)}
                          {payment.reference ? ` · ${payment.reference}` : ''}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#0B0F19]">
                          {formatINR(payment.amountPaise)}
                        </span>
                      </div>
                    ))}
                    {selectedOrder.refunds.map((refund) => (
                      <div key={refund.id} className="flex items-center justify-between gap-2 text-[#B42318]">
                        <span className="truncate">
                          Refund · {refund.reason} ({formatTime12h(refund.createdAt)})
                        </span>
                        <span className="shrink-0 font-mono font-semibold tabular-nums">
                          -{formatINR(refund.amountPaise)}
                        </span>
                      </div>
                    ))}
                    {selectedPaymentSummary && selectedPaymentSummary.remainingDuePaise > 0 ? (
                      <div className="flex items-center justify-between border-t border-[#E2E7EF] pt-1.5 text-[#B45309]">
                        <span className="font-semibold">Balance due</span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatINR(selectedPaymentSummary.remainingDuePaise)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {selectedOrder.status !== 'CANCELLED' ? (
                <Button
                  className="mt-4 w-full"
                  onClick={() =>
                    selectOrder(
                      selectedOrder.id,
                      selectedOrder.status === 'OPEN' ? 'MENU' : 'BILLING',
                    )
                  }
                >
                  {selectedOrder.status === 'COMPLETED'
                    ? 'Open thermal receipt'
                    : selectedOrder.status === 'AWAITING_PAYMENT'
                      ? 'Collect payment'
                      : 'Reopen active order'}
                </Button>
              ) : null}

              <div className="mt-5 border-t border-[#E2E7EF] pt-4">
                <h3 className="text-[14px] font-bold text-[#0B0F19]">Activity</h3>
                <div className="mt-2.5 space-y-2">
                  {selectedOrder.activity.map((ev) => (
                    <div key={ev.id} className="flex gap-2.5 text-[12px]">
                      <span className="font-mono text-[#667085]">{formatTime12h(ev.time)}</span>
                      <span className="text-[#0B0F19]">{ev.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Panel>

            {/* Owner-Only Refund Panel */}
            {currentUser.role === 'OWNER' &&
            selectedOrder.status === 'COMPLETED' &&
            selectedPaymentSummary ? (
              <Panel className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[16px] font-bold text-[#0B0F19]">Owner-only refund</h3>
                  <StatusBadge tone="blue">Owner access only</StatusBadge>
                </div>
                <p className="mt-1 text-[11px] text-[#475569]">
                  Order #{selectedOrder.orderNumber} / Bill {selectedOrder.bill?.billNumber}
                </p>

                <div className="mt-3 space-y-1.5 rounded-[8px] border border-[#E2E7EF] bg-[#F6F8FB] p-3 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-[#475569]">Original collection</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatINR(selectedPaymentSummary.collectedPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#475569]">Already refunded</span>
                    <span className="font-mono font-semibold tabular-nums text-[#B42318]">
                      {formatINR(selectedPaymentSummary.refundedPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#E2E7EF] pt-1.5">
                    <span className="font-semibold text-[#0B0F19]">Maximum refundable</span>
                    <span className="font-mono font-bold tabular-nums text-[#0B0F19]">
                      {formatINR(selectedPaymentSummary.maxRefundablePaise)}
                    </span>
                  </div>
                </div>

                {selectedPaymentSummary.maxRefundablePaise > 0 ? (
                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRefundType('PARTIAL')}
                        className={cn(
                          'min-h-[38px] rounded-[6px] border text-[12px]',
                          refundType === 'PARTIAL'
                            ? 'border-[#014BAA] bg-[#EDF4FF] font-bold text-[#014BAA]'
                            : 'border-[#E2E7EF] bg-white text-[#475569]',
                        )}
                      >
                        Partial refund
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRefundType('FULL');
                          setRefundRupees(
                            String(selectedPaymentSummary.maxRefundablePaise / 100),
                          );
                        }}
                        className={cn(
                          'min-h-[38px] rounded-[6px] border text-[12px]',
                          refundType === 'FULL'
                            ? 'border-[#014BAA] bg-[#EDF4FF] font-bold text-[#014BAA]'
                            : 'border-[#E2E7EF] bg-white text-[#475569]',
                        )}
                      >
                        Full refund
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#0B0F19]">
                        Amount · capped at{' '}
                        {formatINR(selectedPaymentSummary.maxRefundablePaise, {
                          stripZeroDecimals: true,
                        })}
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={selectedPaymentSummary.maxRefundablePaise / 100}
                        value={refundRupees}
                        onChange={(e) => setRefundRupees(e.target.value)}
                        className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] px-3 font-mono text-[13px] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0B0F19]">
                        Reason · required
                      </label>
                      <input
                        type="text"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] px-3 text-[13px]"
                      />
                    </div>

                    <Button
                      variant="destructive"
                      className="w-full"
                      disabled={
                        !refundReason.trim() ||
                        Math.round((Number(refundRupees) || 0) * 100) <= 0 ||
                        Math.round((Number(refundRupees) || 0) * 100) >
                          selectedPaymentSummary.maxRefundablePaise
                      }
                      onClick={() =>
                        recordOwnerRefund(
                          selectedOrder.id,
                          Math.round((Number(refundRupees) || 0) * 100),
                          refundReason,
                        )
                      }
                    >
                      Record owner refund · ₹{refundRupees || 0}
                    </Button>
                  </div>
                ) : null}
              </Panel>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
