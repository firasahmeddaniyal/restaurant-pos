import { useState } from 'react';
import { Check, Printer, RefreshCw } from 'lucide-react';
import { usePos } from '@/store/posStore';
import { formatTime12h } from '@/lib/pricing';
import { Button, Panel, StatusBadge, cn } from '@/components/ui/Primitives';

export function KitchenKotView() {
  const {
    activeBranch,
    branchKots,
    retryKotPrint,
    reprintKotDuplicate,
    clearKotFromActive,
    toggleKotItemCompleted,
    setActiveTab,
    currentUser,
  } = usePos();

  const [tab, setTab] = useState<'ACTIVE' | 'HISTORY'>('ACTIVE');

  const activeTickets = branchKots.filter((k) => !k.clearedFromActive);
  const printedCount = activeTickets.filter((k) => k.printStatus === 'PRINTED').length;
  const pendingCount = activeTickets.filter((k) => k.printStatus === 'PENDING').length;
  const failedCount = activeTickets.filter((k) => k.printStatus === 'FAILED').length;

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[24px] font-bold tracking-tight text-[#0B0F19]">
            Kitchen / KOT
          </h1>
          <span className="text-[12px] text-[#667085]">
            {activeBranch.printers.kitchenDestination} · {activeBranch.printers.paperWidthMm} mm
          </span>
        </div>

        {currentUser.role === 'OWNER' ? (
          <Button variant="secondary" size="sm" onClick={() => setActiveTab('SETTINGS')}>
            <Printer className="h-4 w-4" /> Printer setup
          </Button>
        ) : null}
      </div>

      {/* Tabs + Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('ACTIVE')}
            className={cn(
              'min-h-[36px] rounded-[6px] px-3.5 text-[12px] font-semibold',
              tab === 'ACTIVE'
                ? 'bg-[#014BAA] text-white'
                : 'border border-[#E2E7EF] bg-white text-[#0B0F19] hover:bg-[#F6F8FB]',
            )}
          >
            Active tickets · {activeTickets.length}
          </button>
          <button
            type="button"
            onClick={() => setTab('HISTORY')}
            className={cn(
              'min-h-[36px] rounded-[6px] px-3.5 text-[12px] font-semibold',
              tab === 'HISTORY'
                ? 'bg-[#014BAA] text-white'
                : 'border border-[#E2E7EF] bg-white text-[#0B0F19] hover:bg-[#F6F8FB]',
            )}
          >
            Today’s history · {branchKots.length}
          </button>
        </div>

        <span className="text-[12px] text-[#667085]">
          {printedCount} printed · {pendingCount} pending · {failedCount} failed
        </span>
      </div>

      {tab === 'ACTIVE' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeTickets.map((ticket) => {
            const elapsedMin = Math.max(
              1,
              Math.round((Date.now() - ticket.createdAtEpoch) / 60000),
            );
            const isCancel = ticket.type === 'CANCELLATION';
            const allPrepped =
              !isCancel &&
              ticket.items.length > 0 &&
              ticket.items.every((item) => Boolean(item.completed));

            return (
              <Panel
                key={ticket.id}
                className={cn(
                  'flex flex-col justify-between p-5',
                  isCancel ? 'border-[#F8D0C8] bg-[#FFF0ED]/35' : 'border-[#E2E7EF] bg-white',
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[18px] font-bold text-[#0B0F19]">
                          #{ticket.orderNumber}
                        </span>
                        <span className="rounded-[4px] bg-[#EDF4FF] px-2 py-0.5 font-mono text-[12px] font-bold text-[#014BAA]">
                          KOT {String(ticket.kotNumber).padStart(2, '0')}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] font-semibold text-[#475569]">
                        {ticket.contextLabel}
                      </p>
                    </div>

                    <div className="text-right">
                      <StatusBadge
                        tone={
                          ticket.printStatus === 'PRINTED'
                            ? 'green'
                            : ticket.printStatus === 'PENDING'
                              ? 'amber'
                              : 'red'
                        }
                      >
                        {ticket.printStatus === 'PRINTED'
                          ? ticket.reprintCount > 0
                            ? 'DUPLICATE'
                            : 'Printed'
                          : ticket.printStatus === 'PENDING'
                            ? 'Pending'
                            : 'Failed'}
                      </StatusBadge>
                      <div className="mt-1.5 flex items-center justify-end gap-1.5">
                        <span className="font-mono text-[11px] text-[#667085]">
                          {formatTime12h(ticket.createdAt)}
                        </span>
                        <span
                          className={cn(
                            'rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums',
                            elapsedMin >= 15
                              ? 'bg-[#FFF0ED] text-[#B42318]'
                              : elapsedMin >= 8
                                ? 'bg-[#FFF5E5] text-[#9B5A0A]'
                                : 'bg-[#ECF7F0] text-[#187650]',
                          )}
                        >
                          {elapsedMin}m
                        </span>
                      </div>
                    </div>
                  </div>

                  {isCancel ? (
                    <div className="mt-3">
                      <StatusBadge tone="red">CANCELLATION</StatusBadge>
                    </div>
                  ) : null}

                  {/* Ticket Lines */}
                  <div className="mt-4 space-y-2 border-y border-[#E2E7EF] py-3.5">
                    {ticket.items.map((item, i) => {
                      const completed = !isCancel && Boolean(item.completed);
                      const inner = (
                        <div className="flex items-start gap-2.5 text-left">
                          {!isCancel ? (
                            <span
                              className={cn(
                                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border',
                                completed
                                  ? 'border-[#187650] bg-[#187650] text-white'
                                  : 'border-[#CBD5E1] bg-white',
                              )}
                            >
                              {completed ? <Check className="h-3 w-3" /> : null}
                            </span>
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                'text-[14px] font-bold',
                                completed && 'line-through opacity-55',
                                isCancel ? 'text-[#EF4444]' : 'text-[#0B0F19]',
                              )}
                            >
                              {isCancel
                                ? `CANCEL ${item.qty} × ${item.name}`
                                : `${item.qty} × ${item.name}`}
                            </p>
                            {item.variantName ||
                            item.modifiersText ||
                            item.notes ||
                            item.cancellationReason ? (
                              <p
                                className={cn(
                                  'mt-0.5 text-[12px] text-[#475569]',
                                  completed && 'line-through opacity-55',
                                )}
                              >
                                ↳{' '}
                                {[
                                  item.variantName,
                                  item.modifiersText,
                                  item.notes,
                                  item.cancellationReason
                                    ? `Reason: ${item.cancellationReason}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      );

                      if (isCancel) {
                        return <div key={`${item.orderItemId}-${i}`}>{inner}</div>;
                      }

                      return (
                        <button
                          key={`${item.orderItemId}-${i}`}
                          type="button"
                          onClick={() => toggleKotItemCompleted(ticket.id, item.orderItemId)}
                          className="w-full rounded-[6px] px-1.5 py-1 hover:bg-[#F6F8FB]"
                        >
                          {inner}
                        </button>
                      );
                    })}
                  </div>

                  {ticket.printStatus === 'FAILED' && ticket.printMessage ? (
                    <p className="mt-2.5 text-[11px] font-medium text-[#B42318]">
                      {ticket.printMessage}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  {ticket.printStatus === 'PRINTED' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => reprintKotDuplicate(ticket.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Reprint · marked DUPLICATE
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => retryKotPrint(ticket.id)}>
                      <Printer className="h-3.5 w-3.5" />{' '}
                      {ticket.printStatus === 'FAILED'
                        ? 'Retry print · same KOT'
                        : 'Print ticket'}
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant={allPrepped ? 'primary' : 'secondary'}
                    className={
                      allPrepped
                        ? '!border-[#187650] !bg-[#187650] !text-white hover:!bg-[#135D3F]'
                        : undefined
                    }
                    onClick={() => clearKotFromActive(ticket.id)}
                  >
                    {allPrepped ? 'All prepped · Bump ticket ✓' : 'Done · Clear from queue'}
                  </Button>
                </div>
              </Panel>
            );
          })}

          {activeTickets.length === 0 ? (
            <Panel className="col-span-full p-8 text-center">
              <p className="text-[15px] font-bold text-[#0B0F19]">Kitchen queue is clear</p>
              <p className="mt-1 text-[12px] text-[#475569]">
                New dispatches from the counter will appear here automatically.
              </p>
            </Panel>
          ) : null}
        </div>
      ) : (
        <Panel className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-bold text-[#0B0F19]">Today’s ticket history</h2>
              <p className="mt-0.5 text-[12px] text-[#475569]">
                Original KOT dispatch sequence is retained for every order.
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E2E7EF] text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                  <th className="py-2.5 pr-3">ORDER / KOT</th>
                  <th className="py-2.5 px-3">TABLE / TYPE</th>
                  <th className="py-2.5 px-3">CREATED</th>
                  <th className="py-2.5 px-3">PRINT RECORD</th>
                  <th className="py-2.5 pl-3 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E7EF] text-[12px]">
                {branchKots.map((k) => (
                  <tr key={k.id}>
                    <td className="py-3 pr-3 font-mono font-semibold text-[#0B0F19]">
                      #{k.orderNumber} / {String(k.kotNumber).padStart(2, '0')}
                      {k.type === 'CANCELLATION' ? (
                        <span className="ml-2 text-[10px] font-bold text-[#B42318]">CANCEL</span>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 text-[#475569]">{k.contextLabel}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[#475569]">
                      {formatTime12h(k.createdAt)}
                    </td>
                    <td className="py-3 px-3 text-[#475569]">
                      {k.reprintCount > 0
                        ? `DUPLICATE · ${formatTime12h(k.lastPrintedAt ?? k.createdAt)}`
                        : k.printStatus === 'PRINTED'
                          ? `Printed${k.clearedFromActive ? ' · cleared manually' : ` · ${formatTime12h(k.lastPrintedAt ?? k.createdAt)}`}`
                          : k.printStatus}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => reprintKotDuplicate(k.id)}
                        className="font-semibold text-[#014BAA] hover:underline"
                      >
                        Reprint duplicate →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
