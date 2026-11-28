import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  ShoppingBag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { usePos } from '@/store/posStore';
import { calculateOrderPricing, formatINR, formatTime12h } from '@/lib/pricing';
import { Button, StatusBadge, cn } from '@/components/ui/Primitives';
import type { Order, RestaurantTable } from '@/types/pos';

type FloorFilter = 'ALL' | string;

export function PosHomeView() {
  const {
    activeBranch,
    tables,
    branchOrders,
    isPinModalOpen,
    openOrResumeTable,
    startTakeawayOrder,
    startDeliveryOrder,
    selectOrder,
  } = usePos();

  const [sectionFilter, setSectionFilter] = useState<FloorFilter>('ALL');
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryError, setDeliveryError] = useState<string | null>(null);

  const sectionTabs = useMemo(
    () => activeBranch.sections.map((s) => s.name),
    [activeBranch.sections],
  );

  // Active dine-in order keyed by tableId
  const tableOrderMap = useMemo(() => {
    const map = new Map<string, Order>();
    for (const order of branchOrders) {
      if (
        order.serviceType === 'DINE_IN' &&
        order.tableId &&
        (order.status === 'OPEN' || order.status === 'AWAITING_PAYMENT')
      ) {
        map.set(order.tableId, order);
      }
    }
    return map;
  }, [branchOrders]);

  // Active Takeaway & Delivery orders for 1-tap pickup/dispatch resume
  const activePickupsAndDeliveries = useMemo(
    () =>
      branchOrders.filter(
        (o) =>
          (o.serviceType === 'TAKEAWAY' || o.serviceType === 'DELIVERY') &&
          (o.status === 'OPEN' || o.status === 'AWAITING_PAYMENT'),
      ),
    [branchOrders],
  );

  const visibleTables = useMemo(
    () =>
      sectionFilter === 'ALL'
        ? tables
        : tables.filter((t) => t.sectionName === sectionFilter),
    [tables, sectionFilter],
  );

  const occupiedCount = tableOrderMap.size;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isPinModalOpen) return;
      if (e.key === 'Escape' && deliveryOpen) {
        e.preventDefault();
        setDeliveryOpen(false);
        return;
      }
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      if (e.key === 'F2') {
        e.preventDefault();
        startTakeawayOrder('');
      } else if (e.key === 'F3') {
        e.preventDefault();
        setDeliveryOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPinModalOpen, deliveryOpen, startTakeawayOrder]);

  function handleTableTap(table: RestaurantTable) {
    const existing = tableOrderMap.get(table.id);
    openOrResumeTable(table.id, existing?.guestCount ?? table.seats);
  }

  function handleSubmitDelivery(e: React.FormEvent) {
    e.preventDefault();
    const name = customerName.trim();
    const address = deliveryAddress.trim();
    if (!name || !address) {
      setDeliveryError('Enter customer name and delivery address to open the order.');
      return;
    }
    setDeliveryError(null);
    startDeliveryOrder({
      customerName: name,
      phone: customerPhone.trim() || 'Not provided',
      address,
    });
    setDeliveryOpen(false);
    setCustomerName('');
    setCustomerPhone('');
    setDeliveryAddress('');
  }

  return (
    <div className="space-y-4">
      {/* Compact Header & Service Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[24px] font-bold tracking-tight text-[#0B0F19]">
            Floor plan
          </h1>
          <span className="text-[12px] font-medium text-[#667085]">
            {tables.length - occupiedCount} free · {occupiedCount} occupied
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDeliveryOpen(true)}
            className="min-h-[40px] px-3.5"
          >
            <Truck className="h-4 w-4" />
            New Delivery
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => startTakeawayOrder('')}
            className="min-h-[40px] px-4"
          >
            <ShoppingBag className="h-4 w-4" />
            + Quick Takeaway
          </Button>
        </div>
      </div>

      {/* Slim Horizontal Pickups & Deliveries Rail */}
      {activePickupsAndDeliveries.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
              Pickups & Deliveries · {activePickupsAndDeliveries.length} active
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {activePickupsAndDeliveries.map((order) => {
              const pricing = calculateOrderPricing(
                order.items,
                order.discount,
                activeBranch.taxConfig,
              );
              const totalQty = order.items
                .filter((i) => i.state !== 'CANCELLED')
                .reduce((s, i) => s + i.qty, 0);
              const isBillReady = order.status === 'AWAITING_PAYMENT';

              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => selectOrder(order.id)}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-[8px] border bg-white px-3 py-2.5 text-left shadow-[0_1px_2px_rgba(11,15,25,0.04)] transition-transform duration-75 active:scale-[0.985]',
                    isBillReady
                      ? 'border-[#F7DFB9] bg-[#FFFDF7] hover:border-[#D97706]'
                      : 'border-[#E2E7EF] hover:border-[#014BAA]',
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[12px] font-bold text-[#0B0F19]">
                        #{order.orderNumber}
                      </span>
                      <StatusBadge
                        tone={order.serviceType === 'TAKEAWAY' ? 'green' : 'amber'}
                      >
                        {order.serviceType === 'TAKEAWAY' ? 'Pickup' : 'Delivery'}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 truncate text-[12px] font-semibold text-[#0B0F19]">
                      {order.customerLabel ?? `Order #${order.orderNumber}`}
                      <span className="ml-1.5 font-normal text-[#667085]">
                        · {totalQty} {totalQty === 1 ? 'item' : 'items'}
                      </span>
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-mono text-[13px] font-bold tabular-nums text-[#0B0F19]">
                      {formatINR(order.bill?.totalPaise ?? pricing.totalPaise, {
                        stripZeroDecimals: true,
                      })}
                    </p>
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#014BAA]">
                      {isBillReady ? 'Settle' : 'Open'} <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Section Filter Tabs & Compact Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E7EF] pt-3.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSectionFilter('ALL')}
            className={cn(
              'h-[34px] rounded-[6px] border px-3 text-[12px] font-semibold',
              sectionFilter === 'ALL'
                ? 'border-[#014BAA] bg-[#014BAA] text-white'
                : 'border-[#E2E7EF] bg-white text-[#475569] hover:bg-[#F6F8FB]',
            )}
          >
            All · {tables.length}
          </button>
          {sectionTabs.map((section) => {
            const sectionTables = tables.filter((t) => t.sectionName === section);
            const sectionBusy = sectionTables.filter((t) => tableOrderMap.has(t.id)).length;
            const active = sectionFilter === section;
            return (
              <button
                key={section}
                type="button"
                onClick={() => setSectionFilter(section)}
                className={cn(
                  'h-[34px] rounded-[6px] border px-3 text-[12px] font-semibold',
                  active
                    ? 'border-[#014BAA] bg-[#014BAA] text-white'
                    : 'border-[#E2E7EF] bg-white text-[#475569] hover:bg-[#F6F8FB]',
                )}
              >
                {section} · {sectionTables.length}
                {sectionBusy > 0 ? (
                  <span
                    className={cn(
                      'ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      active ? 'bg-white/20 text-white' : 'bg-[#EDF4FF] text-[#014BAA]',
                    )}
                  >
                    {sectionBusy}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11.5px] font-medium text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#CBD5E1] bg-white" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#014BAA]" />
            Occupied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
            Bill ready
          </span>
        </div>
      </div>

      {/* Architectural Table Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {visibleTables.map((table) => {
          const order = tableOrderMap.get(table.id);
          const isBillReady = order?.status === 'AWAITING_PAYMENT';
          const pricing = order
            ? calculateOrderPricing(order.items, order.discount, activeBranch.taxConfig)
            : null;

          return (
            <button
              key={table.id}
              type="button"
              onClick={() => handleTableTap(table)}
              className={cn(
                'relative flex min-h-[92px] flex-col justify-between rounded-[10px] border p-3 text-left shadow-[0_1px_2px_rgba(11,15,25,0.03)] transition-transform duration-75 active:scale-[0.985]',
                !order && 'border-[#E2E7EF] bg-white hover:border-[#014BAA] hover:bg-[#FAFBFD]',
                order &&
                  !isBillReady &&
                  'border-[#93B8F2] bg-[#F0F6FF] hover:border-[#014BAA]',
                isBillReady &&
                  'border-[#F5C576] bg-[#FFFBEB] hover:border-[#D97706]',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[16px] font-bold leading-tight text-[#0B0F19]">
                    {table.code}
                  </p>
                  {sectionFilter === 'ALL' ? (
                    <p className="mt-0.5 text-[11px] font-medium text-[#667085]">
                      {table.sectionName}
                    </p>
                  ) : null}
                </div>
                {order ? (
                  <StatusBadge tone={isBillReady ? 'amber' : 'blue'}>
                    {isBillReady ? 'Bill ready' : `#${order.orderNumber}`}
                  </StatusBadge>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#F6F8FB] px-1.5 py-0.5 text-[11px] font-semibold text-[#667085]">
                    <Users className="h-3 w-3" />
                    {table.seats}
                  </span>
                )}
              </div>

              {order && pricing ? (
                <div className="mt-2.5 flex items-baseline justify-between border-t border-black/8 pt-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475569]">
                    <Clock className="h-3 w-3 text-[#667085]" />
                    {formatTime12h(order.openedAt)}
                  </span>
                  <span className="font-mono text-[13.5px] font-bold tabular-nums text-[#0B0F19]">
                    {formatINR(order.bill?.totalPaise ?? pricing.totalPaise, {
                      stripZeroDecimals: true,
                    })}
                  </span>
                </div>
              ) : (
                <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-[#94A3B8]">
                  <span>Available</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Delivery Order Drawer */}
      {deliveryOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B0F19]/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delivery-drawer-title"
        >
          <div className="flex h-full w-full max-w-[420px] flex-col justify-between bg-white p-6 shadow-xl">
            <form onSubmit={handleSubmitDelivery} className="flex h-full flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-start justify-between border-b border-[#E2E7EF] pb-4">
                  <div>
                    <h2 id="delivery-drawer-title" className="text-[18px] font-bold text-[#0B0F19]">
                      New delivery order
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[#475569]">
                      Enter dispatch details and move straight to punching items.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeliveryOpen(false)}
                    className="rounded-[6px] p-1.5 text-[#667085] hover:bg-[#F6F8FB] hover:text-[#0B0F19]"
                    aria-label="Close delivery drawer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#0B0F19]">
                    Customer name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Meera Nair"
                    autoFocus
                    className="h-[44px] w-full rounded-[8px] border border-[#E2E7EF] px-3.5 text-[13px] focus:border-[#014BAA] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#0B0F19]">
                    Contact phone (optional)
                  </label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="e.g. 98450 11223"
                    className="h-[44px] w-full rounded-[8px] border border-[#E2E7EF] px-3.5 text-[13px] focus:border-[#014BAA] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#0B0F19]">
                    Delivery address
                  </label>
                  <textarea
                    rows={3}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Flat / house no., street, landmark"
                    className="w-full rounded-[8px] border border-[#E2E7EF] p-3.5 text-[13px] focus:border-[#014BAA] focus:outline-none"
                  />
                </div>

                {deliveryError ? (
                  <p className="rounded-[6px] border border-[#F8D0C8] bg-[#FFF0ED] px-3 py-2 text-[12px] font-medium text-[#B42318]">
                    {deliveryError}
                  </p>
                ) : null}
              </div>

              <div className="flex gap-2.5 border-t border-[#E2E7EF] pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setDeliveryOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="flex-1">
                  Open menu
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
