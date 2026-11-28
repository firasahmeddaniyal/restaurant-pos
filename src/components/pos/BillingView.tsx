import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  Printer,
  Smartphone,
} from 'lucide-react';
import { usePos } from '@/store/posStore';
import { calculatePaymentSummary, formatINR, formatTime12h } from '@/lib/pricing';
import { Button, Panel, StatusBadge, cn } from '@/components/ui/Primitives';
import type { PaymentMethod } from '@/types/pos';

type BillingMode = 'DIRECT' | 'SPLIT';

const PAYMENT_METHODS: Array<{
  id: PaymentMethod;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'CASH', label: 'Cash', icon: Banknote },
  { id: 'UPI', label: 'UPI', icon: Smartphone },
  { id: 'CARD', label: 'Card', icon: CreditCard },
];

export function BillingView() {
  const {
    activeBranch,
    activeOrder,
    isPinModalOpen,
    setPosSubView,
    cancelUnpaidBill,
    recordPayment,
    recordSplitPayments,
    completeAndNextOrder,
    notify,
  } = usePos();

  const [billingMode, setBillingMode] = useState<BillingMode>('DIRECT');

  // Direct payment state
  const [tenderMethod, setTenderMethod] = useState<PaymentMethod>('CASH');
  const [amountInputRupees, setAmountInputRupees] = useState<string>('');
  const [cashTenderedRupees, setCashTenderedRupees] = useState<string>('');
  const [externalRef, setExternalRef] = useState<string>('');

  // Split payment state (Cash + UPI + Card)
  const [splitCashRupees, setSplitCashRupees] = useState<string>('');
  const [splitCashTenderedRupees, setSplitCashTenderedRupees] = useState<string>('');
  const [splitUpiRupees, setSplitUpiRupees] = useState<string>('');
  const [splitCardRupees, setSplitCardRupees] = useState<string>('');

  // Unpaid bill cancellation confirmation
  const [cancelBillOpen, setCancelBillOpen] = useState(false);
  const [cancelBillReason, setCancelBillReason] = useState('Correct guest-requested quantity');
  const lastPaymentSubmitAtRef = useRef(0);

  useEffect(() => {
    const billObj = activeOrder?.bill;
    const isPaidReceipt = Boolean(
      billObj &&
        calculatePaymentSummary(billObj.totalPaise, activeOrder.payments, activeOrder.refunds)
          .isFullyPaid,
    );

    function onKeyDown(e: KeyboardEvent) {
      if (isPinModalOpen) return;
      if (e.key === 'Escape' && cancelBillOpen) {
        e.preventDefault();
        setCancelBillOpen(false);
        return;
      }
      if (
        e.key === 'Enter' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        isPaidReceipt &&
        !cancelBillOpen &&
        Date.now() - lastPaymentSubmitAtRef.current >= 400
      ) {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && tag !== 'BUTTON' && tag !== 'A') {
          e.preventDefault();
          completeAndNextOrder();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPinModalOpen, cancelBillOpen, activeOrder, completeAndNextOrder]);

  if (!activeOrder) {
    return (
      <Panel className="p-8 text-center">
        <p className="text-[14px] text-[#475569]">No order selected.</p>
        <Button className="mt-4" onClick={() => setPosSubView('HOME')}>
          Back to Point of sale
        </Button>
      </Panel>
    );
  }

  const bill = activeOrder.bill;
  if (!bill) {
    return (
      <Panel className="p-8 text-center">
        <h2 className="text-[18px] font-bold text-[#0B0F19]">Bill not generated yet</h2>
        <p className="mt-1 text-[13px] text-[#475569]">
          {activeBranch.kotEnabled === false
            ? 'Add items and generate a bill from the menu.'
            : 'Send items to the kitchen and generate a bill from the menu.'}
        </p>
        <Button className="mt-4" onClick={() => setPosSubView('MENU')}>
          Back to Menu
        </Button>
      </Panel>
    );
  }

  const paySummary = calculatePaymentSummary(bill.totalPaise, activeOrder.payments, activeOrder.refunds);
  const billableItems = activeOrder.items.filter((i) => i.state !== 'CANCELLED');

  // Direct math
  const remainingRupees = (paySummary.remainingDuePaise / 100).toFixed(2);
  const collectAmountPaise = amountInputRupees.trim()
    ? Math.round((Number(amountInputRupees) || 0) * 100)
    : paySummary.remainingDuePaise;
  const tenderedPaise = cashTenderedRupees.trim()
    ? Math.round((Number(cashTenderedRupees) || 0) * 100)
    : collectAmountPaise;
  const changePaise = Math.max(0, tenderedPaise - collectAmountPaise);

  // Smart quick cash pills (>= amount to collect)
  const quickCashNotes = [10000, 20000, 50000, 100000, 200000]
    .filter((note) => note > collectAmountPaise)
    .slice(0, 4);

  // Split payment math (Cash + UPI + Card)
  const toPaise = (v: string) => Math.max(0, Math.round((Number(v) || 0) * 100));
  const mixedCashPaise = toPaise(splitCashRupees);
  const mixedUpiPaise = toPaise(splitUpiRupees);
  const mixedCardPaise = toPaise(splitCardRupees);
  const mixedAllocatedPaise = mixedCashPaise + mixedUpiPaise + mixedCardPaise;
  const mixedRemainingPaise = paySummary.remainingDuePaise - mixedAllocatedPaise;
  const mixedCashTenderedPaise = splitCashTenderedRupees.trim()
    ? toPaise(splitCashTenderedRupees)
    : mixedCashPaise;
  const mixedCashChangePaise = Math.max(0, mixedCashTenderedPaise - mixedCashPaise);
  const mixedOverAllocated = mixedAllocatedPaise > paySummary.remainingDuePaise;
  const mixedCashUnderTendered = mixedCashPaise > 0 && mixedCashTenderedPaise < mixedCashPaise;

  function fillRemainderInto(method: PaymentMethod) {
    const others =
      method === 'CASH'
        ? mixedUpiPaise + mixedCardPaise
        : method === 'UPI'
          ? mixedCashPaise + mixedCardPaise
          : mixedCashPaise + mixedUpiPaise;
    const rem = Math.max(0, paySummary.remainingDuePaise - others);
    const str = rem > 0 ? (rem / 100).toFixed(2) : '';
    if (method === 'CASH') setSplitCashRupees(str);
    else if (method === 'UPI') setSplitUpiRupees(str);
    else setSplitCardRupees(str);
  }

  function clearSplitInputs() {
    setSplitCashRupees('');
    setSplitCashTenderedRupees('');
    setSplitUpiRupees('');
    setSplitCardRupees('');
  }

  function submitDirectPayment(): boolean {
    if (!activeOrder) return false;
    const validCash = tenderMethod !== 'CASH' || tenderedPaise >= collectAmountPaise;
    if (
      collectAmountPaise <= 0 ||
      collectAmountPaise > paySummary.remainingDuePaise ||
      !validCash
    ) {
      return false;
    }
    lastPaymentSubmitAtRef.current = Date.now();
    recordPayment(activeOrder.id, {
      method: tenderMethod,
      status: 'SUCCESS',
      amountPaise: collectAmountPaise,
      tenderedPaise: tenderMethod === 'CASH' ? tenderedPaise : undefined,
      reference:
        tenderMethod !== 'CASH'
          ? externalRef || `REF-${Date.now().toString().slice(-6)}`
          : undefined,
    });
    setAmountInputRupees('');
    setCashTenderedRupees('');
    setExternalRef('');
    return true;
  }

  function handleMixedSplitSubmit() {
    const entries: Array<{ method: PaymentMethod; amountPaise: number; tenderedPaise?: number }> = [];
    if (mixedCashPaise > 0) {
      entries.push({ method: 'CASH', amountPaise: mixedCashPaise, tenderedPaise: mixedCashTenderedPaise });
    }
    if (mixedUpiPaise > 0) entries.push({ method: 'UPI', amountPaise: mixedUpiPaise });
    if (mixedCardPaise > 0) entries.push({ method: 'CARD', amountPaise: mixedCardPaise });

    lastPaymentSubmitAtRef.current = Date.now();
    const res = recordSplitPayments(activeOrder!.id, entries);
    if (res.ok) clearSplitInputs();
  }

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => setPosSubView(activeOrder.status === 'COMPLETED' ? 'HOME' : 'MENU')}
            className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#014BAA] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {activeOrder.status === 'COMPLETED' ? 'Back to Point of sale' : 'Back to Menu'}
          </button>
          <h1 className="text-[24px] font-bold tracking-tight text-[#0B0F19]">
            Billing & collection
          </h1>
          <p className="mt-0.5 text-[12px] text-[#475569]">
            Bill {bill.billNumber} · Order #{activeOrder.orderNumber} (
            {activeOrder.tableCode ?? activeOrder.customerLabel})
          </p>
        </div>

        <StatusBadge tone={paySummary.isFullyPaid ? 'green' : 'amber'}>
          {paySummary.isFullyPaid ? 'Paid in full' : 'Awaiting payment'}
        </StatusBadge>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[390px_1fr]">
        {/* Left: Clean Bill Summary */}
        <div className="space-y-4">
          <Panel className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-[#0B0F19]">Bill summary</h2>
                <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#014BAA]">
                  {bill.billNumber}
                  {bill.invoiceNumber ? ` · ${bill.invoiceNumber}` : ''}
                </p>
              </div>
              <span className="text-[11px] font-medium text-[#667085]">
                {billableItems.reduce((s, i) => s + i.qty, 0)} items
              </span>
            </div>

            <div className="mt-3.5 divide-y divide-[#E2E7EF] border-y border-[#E2E7EF] py-1.5 text-[13px]">
              {billableItems.map((item) => (
                <div key={item.id} className="flex justify-between gap-2 py-2">
                  <span className="text-[#0B0F19]">
                    {item.qty} × {item.itemName}
                    {item.variantName ? (
                      <span className="ml-1 text-[11px] font-medium text-[#667085]">
                        ({item.variantName})
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 font-mono font-semibold tabular-nums">
                    {formatINR(item.lineTotalPaise, { stripZeroDecimals: true })}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3.5 space-y-1.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#475569]">Subtotal</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(bill.subtotalPaise)}
                </span>
              </div>
              {bill.discountPaise > 0 ? (
                <div className="flex justify-between text-[#187650]">
                  <span>Discount</span>
                  <span className="font-mono font-semibold tabular-nums">
                    −{formatINR(bill.discountPaise)}
                  </span>
                </div>
              ) : null}
              {bill.cgstPaise + bill.sgstPaise > 0 ? (
                <div className="flex justify-between text-[#475569]">
                  <span>
                    GST ({((activeBranch.taxConfig.cgstRateBps + activeBranch.taxConfig.sgstRateBps) / 100).toFixed(1)}%)
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatINR(bill.cgstPaise + bill.sgstPaise)}
                  </span>
                </div>
              ) : null}
              <div className="flex items-baseline justify-between border-t border-[#E2E7EF] pt-3">
                <span className="text-[15px] font-bold text-[#0B0F19]">Total</span>
                <span className="font-mono text-[22px] font-bold tabular-nums text-[#0B0F19]">
                  {formatINR(bill.totalPaise)}
                </span>
              </div>
            </div>

            {!paySummary.isFullyPaid ? (
              <div className="mt-4 border-t border-[#E2E7EF] pt-3.5">
                {!cancelBillOpen ? (
                  <button
                    type="button"
                    disabled={paySummary.collectedPaise > 0}
                    onClick={() => setCancelBillOpen(true)}
                    className="w-full rounded-[6px] border border-[#E2E7EF] py-2 text-[12px] font-semibold text-[#B42318] hover:border-[#F8D0C8] hover:bg-[#FFF0ED]/60 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Cancel unpaid bill & edit order
                  </button>
                ) : (
                  <div className="space-y-3 rounded-[8px] border border-[#F8D0C8] bg-[#FFF0ED]/50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-bold text-[#B42318]">
                        Cancel unpaid bill
                      </span>
                      <StatusBadge tone="amber">Number retained</StatusBadge>
                    </div>
                    <input
                      type="text"
                      value={cancelBillReason}
                      onChange={(e) => setCancelBillReason(e.target.value)}
                      placeholder="Cancellation reason · required"
                      className="h-[38px] w-full rounded-[6px] border border-[#E2E7EF] bg-white px-3 text-[12px]"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => setCancelBillOpen(false)}
                      >
                        Keep bill
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="flex-1"
                        disabled={!cancelBillReason.trim()}
                        onClick={() => {
                          cancelUnpaidBill(activeOrder.id, cancelBillReason);
                          setCancelBillOpen(false);
                        }}
                      >
                        Confirm cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </Panel>
        </div>

        {/* Right: Clean Standard Payment Console OR Settled 80mm Paper Receipt */}
        <div className="space-y-4">
          {paySummary.isFullyPaid ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#C6E8D4] bg-[#ECF7F0] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#187650]" />
                  <div>
                    <p className="text-[13px] font-bold text-[#0B0F19]">
                      Paid in full · {formatINR(paySummary.collectedPaise)}
                    </p>
                    <p className="text-[11px] text-[#187650]">
                      {activeOrder.payments
                        .filter((p) => p.status === 'SUCCESS')
                        .map((p) =>
                          `${p.method} ${formatINR(p.amountPaise, { stripZeroDecimals: true })}${
                            p.changePaise ? ` (Change ${formatINR(p.changePaise, { stripZeroDecimals: true })})` : ''
                          }`,
                        )
                        .join(' + ')}
                    </p>
                  </div>
                </div>
                <StatusBadge tone="green">PAID IN FULL</StatusBadge>
              </div>

              <Panel className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E7EF] pb-3.5">
                  <h3 className="text-[15px] font-bold text-[#0B0F19]">
                    Receipt · {activeBranch.printers.paperWidthMm} mm thermal preview
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        notify(
                          'success',
                          `Thermal receipt reprinted on ${activeBranch.printers.paperWidthMm} mm printer.`,
                        )
                      }
                    >
                      <Printer className="h-4 w-4" /> Reprint receipt
                    </Button>
                    <Button size="sm" onClick={completeAndNextOrder}>
                      Done · Next order <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="relative mx-auto mt-4 max-w-[340px] bg-white px-5 py-5 font-mono text-[12px] text-[#0B0F19] shadow-[0_10px_28px_-6px_rgba(15,23,42,0.14)] ring-1 ring-[#E2E7EF]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1.5 left-0 right-0 h-1.5"
                    style={{
                      backgroundImage:
                        'linear-gradient(135deg, #ffffff 50%, transparent 50%), linear-gradient(225deg, #ffffff 50%, transparent 50%)',
                      backgroundSize: '10px 6px',
                    }}
                  />
                  <div className="text-center">
                    <p className="text-[15px] font-bold uppercase tracking-wide">
                      {activeBranch.tenantName}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#475569]">
                      {activeBranch.address}
                      {activeBranch.city &&
                      !activeBranch.address.toLowerCase().includes(activeBranch.city.toLowerCase())
                        ? `, ${activeBranch.city}`
                        : ''}
                    </p>
                    {activeBranch.fssaiNumber ? (
                      <p className="text-[10px] text-[#475569]">
                        FSSAI Lic. {activeBranch.fssaiNumber}
                      </p>
                    ) : null}
                    {activeBranch.taxConfig.gstRegistered ? (
                      <p className="text-[10px] text-[#475569]">
                        GSTIN {activeBranch.taxConfig.gstin}
                      </p>
                    ) : null}
                    <p className="mt-2 border-y border-dashed border-[#CBD5E1] py-1.5 text-[10px]">
                      {bill.invoiceNumber ? `TAX INVOICE ${bill.invoiceNumber} · ` : ''}
                      Bill {bill.billNumber}
                      <br />
                      Order #{activeOrder.orderNumber} · {activeOrder.tableCode ?? activeOrder.customerLabel} · {activeOrder.openedBy}
                    </p>
                  </div>

                  <div className="mt-3 space-y-1">
                    {billableItems.map((item) => (
                      <div key={item.id} className="flex justify-between">
                        <span>
                          {item.qty} {item.itemName}
                          {item.variantName ? ` (${item.variantName})` : ''}
                        </span>
                        <span className="tabular-nums">
                          {formatINR(item.lineTotalPaise, { stripZeroDecimals: true })}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 space-y-1 border-t border-dashed border-[#CBD5E1] pt-2">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatINR(bill.subtotalPaise)}</span>
                    </div>
                    {bill.discountPaise > 0 ? (
                      <div className="flex justify-between">
                        <span>Discount</span>
                        <span>−{formatINR(bill.discountPaise)}</span>
                      </div>
                    ) : null}
                    {bill.cgstPaise > 0 ? (
                      <>
                        <div className="flex justify-between">
                          <span>CGST {(activeBranch.taxConfig.cgstRateBps / 100).toFixed(1)}%</span>
                          <span>{formatINR(bill.cgstPaise)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>SGST {(activeBranch.taxConfig.sgstRateBps / 100).toFixed(1)}%</span>
                          <span>{formatINR(bill.sgstPaise)}</span>
                        </div>
                      </>
                    ) : null}
                    <div className="flex justify-between border-t border-dashed border-[#CBD5E1] pt-1.5 text-[14px] font-bold">
                      <span>TOTAL</span>
                      <span>{formatINR(bill.totalPaise)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-[#475569]">
                      <span>
                        {activeOrder.payments
                          .filter((p) => p.status === 'SUCCESS')
                          .map((p) => `${p.method} ${formatINR(p.amountPaise, { stripZeroDecimals: true })}`)
                          .join(' + ')}
                      </span>
                      <span>Balance ₹0.00</span>
                    </div>
                  </div>

                  <p className="mt-3 text-center text-[10px] text-[#667085]">
                    {activeBranch.receiptFooter?.trim() || 'Thank you. Please visit again.'}
                  </p>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-1.5 left-0 right-0 h-1.5"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #ffffff 50%, transparent 50%), linear-gradient(315deg, #ffffff 50%, transparent 50%)',
                      backgroundSize: '10px 6px',
                    }}
                  />
                </div>
              </Panel>
            </>
          ) : (
            <Panel className="p-6">
              {/* Top Balance Due & Direct / Split Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E7EF] pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Balance due
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-2.5">
                    <span className="font-mono text-[30px] font-bold leading-none tabular-nums text-[#0B0F19]">
                      {formatINR(paySummary.remainingDuePaise)}
                    </span>
                    {paySummary.collectedPaise > 0 ? (
                      <span className="rounded-full bg-[#ECF7F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#187650]">
                        {formatINR(paySummary.collectedPaise)} collected
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Only TWO Clean Billing Modes: Direct | Split */}
                <div
                  role="tablist"
                  aria-label="Payment mode"
                  className="inline-flex rounded-[8px] border border-[#E2E7EF] bg-[#F6F8FB] p-1"
                >
                  {(
                    [
                      { id: 'DIRECT', label: 'Direct' },
                      { id: 'SPLIT', label: 'Split' },
                    ] as const
                  ).map((mode) => {
                    const active = billingMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setBillingMode(mode.id)}
                        className={cn(
                          'min-w-[88px] rounded-[6px] px-4 py-1.5 text-[12.5px] font-semibold',
                          active
                            ? 'bg-[#014BAA] text-white shadow-xs'
                            : 'text-[#475569] hover:text-[#0B0F19]',
                        )}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Any recorded partial payments shown compactly */}
              {activeOrder.payments.length > 0 ? (
                <div className="mt-4 space-y-1.5">
                  {activeOrder.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-[6px] border border-[#C6E8D4] bg-[#ECF7F0]/50 px-3 py-2 text-[12px]"
                    >
                      <span className="font-semibold text-[#0B0F19]">
                        {p.method} · {formatINR(p.amountPaise)}
                        {p.changePaise ? ` (Change ${formatINR(p.changePaise)})` : ''}
                      </span>
                      <span className="text-[11px] text-[#667085]">{formatTime12h(p.createdAt)}</span>
                    </div>
                  ))}
                </div>
              ) : null}

              {billingMode === 'DIRECT' ? (
                /* DIRECT MODE: One Payment Method */
                <div className="mt-5 space-y-5">
                  <div className="grid grid-cols-3 gap-2.5">
                    {PAYMENT_METHODS.map(({ id, label, icon: Icon }) => {
                      const active = tenderMethod === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setTenderMethod(id)}
                          className={cn(
                            'flex min-h-[54px] items-center justify-center gap-2 rounded-[8px] border text-[13.5px] font-bold',
                            active
                              ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA] ring-1 ring-[#014BAA]'
                              : 'border-[#E2E7EF] bg-white text-[#0B0F19] hover:bg-[#F6F8FB]',
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-[12px] font-semibold text-[#0B0F19]">
                        Amount (₹)
                      </label>
                      <div className="relative mt-1.5">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[14px] text-[#667085]">
                          ₹
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={amountInputRupees}
                          placeholder={remainingRupees}
                          onChange={(e) => setAmountInputRupees(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            if (submitDirectPayment()) {
                              e.preventDefault();
                              e.stopPropagation();
                            }
                          }}
                          aria-label="Payment amount"
                          className="h-[46px] w-full rounded-[8px] border border-[#E2E7EF] pl-7 pr-3 font-mono text-[15px] font-semibold tabular-nums focus:border-[#014BAA] focus:outline-none"
                        />
                      </div>
                    </div>

                    {tenderMethod === 'CASH' ? (
                      <div>
                        <label className="block text-[12px] font-semibold text-[#0B0F19]">
                          Cash received (₹)
                        </label>
                        <div className="relative mt-1.5">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[14px] text-[#667085]">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={cashTenderedRupees}
                            placeholder={(collectAmountPaise / 100).toFixed(2)}
                            onChange={(e) => setCashTenderedRupees(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key !== 'Enter') return;
                              if (submitDirectPayment()) {
                                e.preventDefault();
                                e.stopPropagation();
                              }
                            }}
                            aria-label="Cash received"
                            className="h-[46px] w-full rounded-[8px] border border-[#E2E7EF] pl-7 pr-3 font-mono text-[15px] font-semibold tabular-nums focus:border-[#014BAA] focus:outline-none"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[12px] font-semibold text-[#0B0F19]">
                          Reference / last 4 digits (optional)
                        </label>
                        <input
                          type="text"
                          value={externalRef}
                          placeholder="e.g. 631045762891"
                          onChange={(e) => setExternalRef(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            if (submitDirectPayment()) {
                              e.preventDefault();
                              e.stopPropagation();
                            }
                          }}
                          className="mt-1.5 h-[46px] w-full rounded-[8px] border border-[#E2E7EF] px-3 font-mono text-[13px] focus:border-[#014BAA] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {tenderMethod === 'CASH' ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCashTenderedRupees((collectAmountPaise / 100).toFixed(2))}
                          className="min-h-[34px] rounded-[6px] border border-[#014BAA]/30 bg-[#EDF4FF] px-3 font-mono text-[12px] font-semibold text-[#014BAA] hover:bg-[#DCE9FF]"
                        >
                          Exact ({formatINR(collectAmountPaise, { stripZeroDecimals: true })})
                        </button>
                        {quickCashNotes.map((notePaise) => (
                          <button
                            key={notePaise}
                            type="button"
                            onClick={() => setCashTenderedRupees(String(notePaise / 100))}
                            className="min-h-[34px] rounded-[6px] border border-[#E2E7EF] bg-[#F6F8FB] px-3 font-mono text-[12px] font-semibold text-[#0B0F19] hover:border-[#014BAA] hover:bg-white"
                          >
                            {formatINR(notePaise, { stripZeroDecimals: true })}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center justify-between rounded-[8px] border border-[#E2E7EF] bg-[#F6F8FB] px-4 py-3">
                        <span className="text-[13px] font-semibold text-[#475569]">Change due</span>
                        <span
                          className={cn(
                            'font-mono text-[18px] font-bold tabular-nums',
                            tenderedPaise < collectAmountPaise ? 'text-[#B42318]' : 'text-[#0B0F19]',
                          )}
                        >
                          {tenderedPaise < collectAmountPaise
                            ? 'Short cash'
                            : formatINR(changePaise)}
                        </span>
                      </div>

                      <Button
                        className="w-full"
                        disabled={
                          collectAmountPaise <= 0 ||
                          collectAmountPaise > paySummary.remainingDuePaise ||
                          tenderedPaise < collectAmountPaise
                        }
                        onClick={submitDirectPayment}
                      >
                        Complete Cash payment · {formatINR(collectAmountPaise)}
                      </Button>
                    </>
                  ) : (
                    <Button
                      className="w-full"
                      disabled={
                        collectAmountPaise <= 0 ||
                        collectAmountPaise > paySummary.remainingDuePaise
                      }
                      onClick={submitDirectPayment}
                    >
                      Complete {tenderMethod} payment · {formatINR(collectAmountPaise)}
                    </Button>
                  )}
                </div>
              ) : (
                /* SPLIT MODE: Split Across Cash / UPI / Card */
                <div className="mt-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E2E7EF] bg-[#F6F8FB] px-3.5 py-2.5 text-[12px]">
                    <span className="text-[#475569]">
                      Split payment across{' '}
                      <strong className="text-[#0B0F19]">Cash, UPI & Card</strong>
                    </span>
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          'font-mono font-bold tabular-nums',
                          mixedOverAllocated
                            ? 'text-[#B42318]'
                            : mixedRemainingPaise === 0
                              ? 'text-[#187650]'
                              : 'text-[#014BAA]',
                        )}
                      >
                        {mixedOverAllocated
                          ? `Over by ${formatINR(Math.abs(mixedRemainingPaise))}`
                          : mixedRemainingPaise === 0 && mixedAllocatedPaise > 0
                            ? 'Balanced ✓'
                            : `${formatINR(mixedRemainingPaise)} unassigned`}
                      </span>
                      {mixedAllocatedPaise > 0 ? (
                        <button
                          type="button"
                          onClick={clearSplitInputs}
                          className="font-semibold text-[#667085] hover:text-[#0B0F19] hover:underline"
                        >
                          Clear
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {/* Cash Split Row */}
                    <div className="rounded-[8px] border border-[#E2E7EF] bg-white p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex w-20 shrink-0 items-center gap-2 text-[13px] font-bold text-[#0B0F19]">
                          <Banknote className="h-4 w-4 text-[#187650]" />
                          Cash
                        </div>
                        <div className="relative flex-1">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[13px] text-[#667085]">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={splitCashRupees}
                            onChange={(e) => setSplitCashRupees(e.target.value)}
                            placeholder="0.00"
                            aria-label="Split cash amount"
                            className="h-[40px] w-full rounded-[6px] border border-[#E2E7EF] pl-7 pr-3 font-mono text-[14px] font-semibold tabular-nums focus:border-[#014BAA] focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => fillRemainderInto('CASH')}
                          className="h-[40px] shrink-0 rounded-[6px] border border-[#E2E7EF] bg-[#F6F8FB] px-3 text-[12px] font-semibold text-[#014BAA] hover:border-[#014BAA] hover:bg-[#EDF4FF]"
                        >
                          Fill rest
                        </button>
                      </div>

                      {mixedCashPaise > 0 ? (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5 text-[12px]">
                          <div className="flex items-center gap-2">
                            <span className="text-[#475569]">Cash received ₹</span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={splitCashTenderedRupees}
                              onChange={(e) => setSplitCashTenderedRupees(e.target.value)}
                              placeholder={(mixedCashPaise / 100).toFixed(2)}
                              className="h-8 w-28 rounded-[6px] border border-[#E2E7EF] px-2.5 font-mono text-[12px] font-semibold"
                            />
                          </div>
                          <span
                            className={cn(
                              'font-mono font-semibold',
                              mixedCashUnderTendered ? 'text-[#B42318]' : 'text-[#0B0F19]',
                            )}
                          >
                            {mixedCashUnderTendered
                              ? 'Short cash'
                              : `Change ${formatINR(mixedCashChangePaise)}`}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {/* UPI Split Row */}
                    <div className="flex items-center gap-3 rounded-[8px] border border-[#E2E7EF] bg-white p-3.5">
                      <div className="flex w-20 shrink-0 items-center gap-2 text-[13px] font-bold text-[#0B0F19]">
                        <Smartphone className="h-4 w-4 text-[#014BAA]" />
                        UPI
                      </div>
                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[13px] text-[#667085]">
                          ₹
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={splitUpiRupees}
                          onChange={(e) => setSplitUpiRupees(e.target.value)}
                          placeholder="0.00"
                          aria-label="Split UPI amount"
                          className="h-[40px] w-full rounded-[6px] border border-[#E2E7EF] pl-7 pr-3 font-mono text-[14px] font-semibold tabular-nums focus:border-[#014BAA] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => fillRemainderInto('UPI')}
                        className="h-[40px] shrink-0 rounded-[6px] border border-[#E2E7EF] bg-[#F6F8FB] px-3 text-[12px] font-semibold text-[#014BAA] hover:border-[#014BAA] hover:bg-[#EDF4FF]"
                      >
                        Fill rest
                      </button>
                    </div>

                    {/* Card Split Row */}
                    <div className="flex items-center gap-3 rounded-[8px] border border-[#E2E7EF] bg-white p-3.5">
                      <div className="flex w-20 shrink-0 items-center gap-2 text-[13px] font-bold text-[#0B0F19]">
                        <CreditCard className="h-4 w-4 text-[#475569]" />
                        Card
                      </div>
                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[13px] text-[#667085]">
                          ₹
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={splitCardRupees}
                          onChange={(e) => setSplitCardRupees(e.target.value)}
                          placeholder="0.00"
                          aria-label="Split Card amount"
                          className="h-[40px] w-full rounded-[6px] border border-[#E2E7EF] pl-7 pr-3 font-mono text-[14px] font-semibold tabular-nums focus:border-[#014BAA] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => fillRemainderInto('CARD')}
                        className="h-[40px] shrink-0 rounded-[6px] border border-[#E2E7EF] bg-[#F6F8FB] px-3 text-[12px] font-semibold text-[#014BAA] hover:border-[#014BAA] hover:bg-[#EDF4FF]"
                      >
                        Fill rest
                      </button>
                    </div>
                  </div>

                  <Button
                    className="w-full"
                    disabled={
                      mixedAllocatedPaise <= 0 ||
                      mixedOverAllocated ||
                      mixedCashUnderTendered
                    }
                    onClick={handleMixedSplitSubmit}
                  >
                    {mixedAllocatedPaise > 0
                      ? `Complete split payment · ${formatINR(mixedAllocatedPaise)} (${[
                          mixedCashPaise > 0 ? 'Cash' : null,
                          mixedUpiPaise > 0 ? 'UPI' : null,
                          mixedCardPaise > 0 ? 'Card' : null,
                        ]
                          .filter(Boolean)
                          .join(' + ')})`
                      : 'Enter split amounts across Cash, UPI, or Card'}
                  </Button>
                </div>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
