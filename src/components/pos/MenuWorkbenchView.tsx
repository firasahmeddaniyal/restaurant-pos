import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Clock,
  Flame,
  Minus,
  Percent,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { usePos } from '@/store/posStore';
import { useSlashSearchShortcut } from '@/lib/keyboard';
import { calculateOrderPricing, formatINR, validateDiscount } from '@/lib/pricing';
import {
  Button,
  Panel,
  StatusBadge,
  VegIndicator,
  cn,
} from '@/components/ui/Primitives';
import type { MenuItem } from '@/types/pos';

type FilterTab = 'ALL' | 'FAVOURITES' | string;

export function MenuWorkbenchView() {
  const {
    activeBranch,
    categories,
    menuItems,
    tables,
    branchOrders,
    activeOrder,
    currentUser,
    isPinModalOpen,
    setPosSubView,
    releaseEmptyOrder,
    addOrderItem,
    updateNewItemQty,
    toggleNewItemHold,
    decrementNewMenuItem,
    removeNewItem,
    toggleMenuItemFavourite,
    transferTable,
    updateOrderGuestCount,
    updateOrderLabel,
    sendNewItemsToKitchen,
    cancelSentItem,
    setOrderDiscount,
    generateBill,
  } = usePos();

  const [activeFilter, setActiveFilter] = useState<FilterTab>(() =>
    menuItems.some((i) => i.isFavourite) ? 'FAVOURITES' : 'ALL',
  );
  const [vegOnly, setVegOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Quick Inline Discount in Cart
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [discountVal, setDiscountVal] = useState('10');
  const [discountError, setDiscountError] = useState<string | null>(null);

  // Transfer Table Modal
  const [transferModalOpen, setTransferModalOpen] = useState(false);

  // Takeaway Name Inline Edit
  const [editingLabel, setEditingLabel] = useState(false);
  const [labelDraft, setLabelDraft] = useState('');

  // Sent item cancellation inline modal
  const [cancellingItemId, setCancellingItemId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('Guest changed their selection');

  const dishSearchProps = useSlashSearchShortcut(
    searchInputRef,
    searchQuery,
    setSearchQuery,
    isPinModalOpen,
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isPinModalOpen) return;
      if (e.key === 'F4' && activeOrder && activeOrder.status === 'OPEN' && activeBranch.kotEnabled !== false) {
        e.preventDefault();
        sendNewItemsToKitchen(activeOrder.id);
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key === 'Enter' || e.key === 'F8') &&
        activeOrder &&
        activeOrder.status === 'OPEN'
      ) {
        e.preventDefault();
        generateBill(activeOrder.id);
      } else if (e.key === 'Escape') {
        setCancellingItemId(null);
        setTransferModalOpen(false);
        setDiscountOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPinModalOpen, activeOrder, activeBranch.kotEnabled]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (vegOnly && item.vegType !== 'VEG') return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.categoryName.toLowerCase().includes(q)
        );
      }
      if (activeFilter === 'ALL') return true;
      if (activeFilter === 'FAVOURITES') return item.isFavourite;
      return item.categoryId === activeFilter;
    });
  }, [menuItems, vegOnly, searchQuery, activeFilter]);

  // Precompute inline NEW qty (overall & per-variant) + SENT qty per menu item
  const cartCountsByItem = useMemo(() => {
    const map = new Map<
      string,
      { newQty: number; sentQty: number; byVariant: Record<string, number> }
    >();
    if (!activeOrder) return map;
    for (const item of activeOrder.items) {
      if (item.state === 'CANCELLED') continue;
      const cur = map.get(item.menuItemId) ?? {
        newQty: 0,
        sentQty: 0,
        byVariant: {},
      };
      if (item.state === 'NEW') {
        cur.newQty = Number((cur.newQty + item.qty).toFixed(2));
        if (item.variantId) {
          cur.byVariant[item.variantId] = Number(
            ((cur.byVariant[item.variantId] ?? 0) + item.qty).toFixed(2),
          );
        }
      } else if (item.state === 'SENT') {
        cur.sentQty = Number((cur.sentQty + item.qty).toFixed(2));
      }
      map.set(item.menuItemId, cur);
    }
    return map;
  }, [activeOrder]);

  const occupiedTableIds = useMemo(
    () =>
      new Set(
        branchOrders
          .filter(
            (o) =>
              o.serviceType === 'DINE_IN' &&
              o.tableId &&
              (o.status === 'OPEN' || o.status === 'AWAITING_PAYMENT'),
          )
          .map((o) => o.tableId!),
      ),
    [branchOrders],
  );

  if (!activeOrder) {
    return (
      <Panel className="p-8 text-center">
        <h2 className="text-[18px] font-bold text-[#0B0F19]">No active order selected</h2>
        <p className="mt-1 text-[13px] text-[#475569]">
          Choose a table or start a takeaway/delivery order from Point of sale.
        </p>
        <Button className="mt-4" onClick={() => setPosSubView('HOME')}>
          Go to Point of sale
        </Button>
      </Panel>
    );
  }

  const pricing = calculateOrderPricing(
    activeOrder.items,
    activeOrder.discount,
    activeBranch.taxConfig,
  );
  const newItems = activeOrder.items.filter((i) => i.state === 'NEW');
  const sentItems = activeOrder.items.filter((i) => i.state === 'SENT');
  const canEdit = activeOrder.status === 'OPEN';
  const kotEnabled = activeBranch.kotEnabled !== false;
  const allowDirectBilling = !kotEnabled || activeOrder.serviceType !== 'DINE_IN';

  function triggerAddPulse(itemId: string) {
    setJustAddedId(itemId);
    window.setTimeout(() => {
      setJustAddedId((cur) => (cur === itemId ? null : cur));
    }, 180);
  }

  function addItemOptimistically(item: MenuItem, variantId?: string) {
    if (!canEdit || !item.available) return;
    const resolvedVariantId =
      item.pricingMode === 'VARIANTS'
        ? variantId ??
          item.variants?.find((v) => v.isDefault)?.id ??
          item.variants?.[0]?.id
        : undefined;
    const res = addOrderItem(activeOrder!.id, {
      menuItem: item,
      variantId: resolvedVariantId,
      modifiers: [],
      qty: 1,
    });
    if (res.ok) triggerAddPulse(item.id);
  }

  function handleApplyInlineDiscount() {
    if (!activeOrder) return;
    const rawNum = Math.max(0, Number(discountVal) || 0);
    if (rawNum === 0) {
      setOrderDiscount(activeOrder.id, null);
      setDiscountError(null);
      setDiscountOpen(false);
      return;
    }
    const candidate =
      discountType === 'PERCENT'
        ? { type: 'PERCENT' as const, value: rawNum }
        : { type: 'FIXED' as const, value: Math.round(rawNum * 100) };

    const validation = validateDiscount(
      pricing.subtotalPaise,
      candidate,
      currentUser.role,
      activeBranch.cashierLimits,
    );
    if (!validation.valid) {
      setDiscountError(validation.error ?? 'Exceeds discount limit');
      return;
    }
    const res = setOrderDiscount(activeOrder.id, candidate);
    if (res.ok) {
      setDiscountError(null);
      setDiscountOpen(false);
    } else {
      setDiscountError(res.error ?? 'Unable to apply');
    }
  }

  return (
    <div className="space-y-4">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <button
            type="button"
            onClick={() => {
              if (
                activeOrder.status === 'OPEN' &&
                !activeOrder.bill &&
                activeOrder.items.every((i) => i.state === 'CANCELLED')
              ) {
                releaseEmptyOrder(activeOrder.id);
              } else {
                setPosSubView('HOME');
              }
            }}
            className="inline-flex items-center gap-1 font-semibold text-[#014BAA] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {activeOrder.status === 'OPEN' &&
            !activeOrder.bill &&
            activeOrder.items.every((i) => i.state === 'CANCELLED')
              ? activeOrder.serviceType === 'DINE_IN'
                ? 'Release empty table'
                : 'Close empty order'
              : 'Floor plan'}
          </button>
          <span className="text-[#CBD5E1]">/</span>
          <span className="font-mono font-bold text-[#0B0F19]">
            #{activeOrder.orderNumber}
          </span>

          {activeOrder.serviceType === 'DINE_IN' ? (
            <>
              <span className="font-semibold text-[#475569]">
                {activeOrder.tableCode} · {activeOrder.sectionName}
              </span>
              {canEdit ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      updateOrderGuestCount(
                        activeOrder.id,
                        ((activeOrder.guestCount ?? 2) % 8) + 1,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#E2E7EF] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#475569] hover:border-[#014BAA] hover:text-[#014BAA]"
                    title="Tap to adjust party size"
                  >
                    <Users className="h-3 w-3" /> {activeOrder.guestCount ?? 2} guests
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransferModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#E2E7EF] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#014BAA] hover:bg-[#EDF4FF]"
                  >
                    <ArrowLeftRight className="h-3 w-3" /> Move table
                  </button>
                </>
              ) : null}
            </>
          ) : editingLabel ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateOrderLabel(activeOrder.id, labelDraft);
                setEditingLabel(false);
              }}
              className="inline-flex items-center gap-1"
            >
              <input
                type="text"
                autoFocus
                value={labelDraft}
                onChange={(e) => setLabelDraft(e.target.value)}
                onBlur={() => {
                  updateOrderLabel(activeOrder.id, labelDraft);
                  setEditingLabel(false);
                }}
                placeholder="Guest name"
                className="h-6 rounded border border-[#014BAA] px-2 text-[11px]"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setLabelDraft(activeOrder.customerLabel ?? '');
                setEditingLabel(true);
              }}
              className="rounded-[4px] border border-[#E2E7EF] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#475569] hover:border-[#014BAA] hover:text-[#014BAA]"
            >
              {activeOrder.customerLabel ?? 'Add guest name'}
            </button>
          )}
        </div>

        <span className="text-[12px] text-[#667085]">
          Tap tile to add · ★ Star frequent dishes to Favourites
        </span>
      </div>

      {/* 2-Pane Split: Optimistic Menu Grid (Left) + Sticky Current Order Cart (Right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_305px] xl:grid-cols-[1fr_325px]">
        {/* Left: Search + Category Filter Strip + 3-Col Optimistic Grid */}
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                {...dishSearchProps}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
                  const firstAvailable = filteredItems.find((item) => item.available);
                  if (!firstAvailable || !canEdit) return;
                  e.preventDefault();
                  e.stopPropagation();
                  addItemOptimistically(firstAvailable);
                  setSearchQuery('');
                }}
                placeholder="Search dishes… (Enter adds top match)"
                className="h-[42px] w-full rounded-[8px] border border-[#E2E7EF] bg-white pl-10 pr-24 text-[13px] text-[#0B0F19] placeholder:text-[#667085] focus:border-[#014BAA] focus:outline-none"
              />
              {searchQuery.trim() && filteredItems.some((i) => i.available) ? (
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-[#C6E8D4] bg-[#ECF7F0] px-2 py-0.5 font-mono text-[10px] font-bold text-[#187650]">
                  ↵ Add first
                </span>
              ) : (
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-[#E2E7EF] bg-[#F6F8FB] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#667085]">
                  ⌘ K
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={cn(
                'inline-flex h-[42px] items-center gap-2 rounded-[8px] border px-3 text-[12px] font-semibold',
                vegOnly
                  ? 'border-[#187650] bg-[#ECF7F0] text-[#187650]'
                  : 'border-[#E2E7EF] bg-white text-[#475569] hover:bg-[#F6F8FB]',
              )}
            >
              <VegIndicator type="VEG" />
              Veg only
            </button>
          </div>

          {/* Single-Row Categories (Favourites default first) */}
          <div className="flex flex-wrap gap-1.5">
            {[
              {
                id: 'FAVOURITES',
                label: `Favourites · ${menuItems.filter((i) => i.isFavourite).length}`,
                isFav: true,
              },
              { id: 'ALL', label: `All · ${menuItems.length}`, isFav: false },
              ...categories.map((cat) => ({
                id: cat.id,
                label: cat.name === 'Main course' ? 'Mains' : cat.name,
                isFav: false,
              })),
            ].map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={cn(
                    'inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 text-[11.5px] transition-transform duration-75 active:scale-[0.985]',
                    active
                      ? 'bg-[#014BAA] font-bold text-white'
                      : 'border border-[#E2E7EF] bg-white font-medium text-[#0B0F19] hover:bg-[#F6F8FB]',
                  )}
                >
                  {tab.isFav ? (
                    <Star
                      className={cn(
                        'h-3 w-3',
                        active
                          ? 'fill-white/90 text-white'
                          : 'fill-[#DCE8FC] text-[#3A7FD5]',
                      )}
                    />
                  ) : null}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Compact 3-Column Optimistic Dish Grid */}
          {filteredItems.length === 0 ? (
            <Panel className="p-8 text-center">
              <p className="text-[13px] font-semibold text-[#0B0F19]">No dishes match this filter.</p>
              <p className="mt-1 text-[12px] text-[#667085]">
                {activeFilter === 'FAVOURITES'
                  ? 'Tap ★ on any dish to pin it to Favourites for fast billing.'
                  : 'Try clearing search or switching category tabs.'}
              </p>
            </Panel>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((item) => {
                const basePrice =
                  item.pricingMode === 'VARIANTS'
                    ? item.variants?.find((v) => v.isDefault)?.pricePaise ??
                      item.variants?.[0]?.pricePaise ??
                      0
                    : item.directPricePaise ?? 0;
                const counts = cartCountsByItem.get(item.id);
                const newQty = counts?.newQty ?? 0;
                const sentQty = counts?.sentQty ?? 0;
                const isPulsing = justAddedId === item.id;
                const isVariants = item.pricingMode === 'VARIANTS' && (item.variants?.length ?? 0) > 0;

                return (
                  <div
                    key={item.id}
                    onClick={() => addItemOptimistically(item)}
                    className={cn(
                      'group flex min-h-[92px] flex-col justify-between rounded-[8px] border bg-white p-3 shadow-[0_1px_2px_rgba(11,15,25,0.03)] transition-transform duration-75 select-none',
                      isPulsing
                        ? 'border-[#014BAA] bg-[#EDF4FF]/80 ring-2 ring-[#014BAA]/25'
                        : newQty > 0
                          ? 'border-[#93B8F2] bg-[#F4F8FF]'
                          : 'border-[#E2E7EF]',
                      item.available && canEdit
                        ? 'cursor-pointer hover:border-[#014BAA] hover:shadow-sm active:scale-[0.985]'
                        : 'cursor-not-allowed opacity-60',
                    )}
                  >
                    {/* Top Row: Aligned Veg/Non-veg dot + Title + Subtle Star/Sent tag */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-1.5">
                        <span className="flex h-[18px] shrink-0 items-center">
                          <VegIndicator type={item.vegType} />
                        </span>
                        <h3 className="line-clamp-2 text-[13px] font-bold leading-[18px] text-[#0B0F19]">
                          {item.name}
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {isVariants && sentQty > 0 ? (
                          <span className="rounded bg-[#ECF7F0] px-1.5 py-0.5 text-[10px] font-bold text-[#187650]">
                            Sent ×{sentQty}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleMenuItemFavourite(item.id);
                          }}
                          title={item.isFavourite ? 'Remove from Favourites' : 'Star as Favourite'}
                          aria-label={
                            item.isFavourite
                              ? `Unstar ${item.name}`
                              : `Star ${item.name} as favourite`
                          }
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] transition-opacity hover:bg-[#EDF4FF]',
                            item.isFavourite
                              ? 'opacity-80 hover:opacity-100'
                              : 'opacity-0 group-hover:opacity-100 focus:opacity-100',
                          )}
                        >
                          <Star
                            className={cn(
                              'h-3 w-3',
                              item.isFavourite
                                ? 'fill-[#DCE8FC] text-[#3A7FD5]'
                                : 'text-[#94A3B8] hover:text-[#3A7FD5]',
                            )}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Bottom Row: Direct Price + Inline Stepper OR Inline Half/Full Portion Pills */}
                    {!item.available ? (
                      <div className="mt-2.5 flex items-center justify-between">
                        <span className="font-mono text-[12px] text-[#667085] line-through">
                          {formatINR(basePrice, { stripZeroDecimals: true })}
                        </span>
                        <StatusBadge tone="red">Sold out</StatusBadge>
                      </div>
                    ) : isVariants && item.variants ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {item.variants.map((variant) => {
                          const vQty = counts?.byVariant[variant.id] ?? 0;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              disabled={!canEdit}
                              onClick={(e) => {
                                e.stopPropagation();
                                addItemOptimistically(item, variant.id);
                              }}
                              className={cn(
                                'inline-flex flex-1 items-center justify-center gap-1 rounded-[5px] border px-2 py-1 text-[11px] font-semibold',
                                vQty > 0
                                  ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                                  : 'border-[#E2E7EF] bg-[#F6F8FB] text-[#0B0F19] hover:border-[#014BAA] hover:bg-white',
                              )}
                            >
                              <span>{variant.name}</span>
                              <span className="font-mono font-bold tabular-nums">
                                {formatINR(variant.pricePaise, { stripZeroDecimals: true })}
                              </span>
                              {vQty > 0 ? (
                                <span className="rounded bg-[#014BAA] px-1 font-mono text-[9px] font-bold text-white">
                                  ×{vQty}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[13px] font-bold tabular-nums text-[#0B0F19]">
                            {formatINR(basePrice, { stripZeroDecimals: true })}
                          </span>
                          {sentQty > 0 ? (
                            <span className="rounded bg-[#ECF7F0] px-1.5 py-0.5 text-[10px] font-bold text-[#187650]">
                              Sent ×{sentQty}
                            </span>
                          ) : null}
                        </div>

                        {newQty > 0 && canEdit ? (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center rounded-[5px] border border-[#014BAA] bg-[#EDF4FF]"
                          >
                            <button
                              type="button"
                              onClick={() => decrementNewMenuItem(activeOrder.id, item.id)}
                              className="flex h-6 w-6 items-center justify-center text-[#014BAA] hover:bg-[#DCE8FC]"
                              aria-label={`Remove one ${item.name}`}
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[20px] text-center font-mono text-[11px] font-bold tabular-nums text-[#014BAA]">
                              {newQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => addItemOptimistically(item)}
                              className="flex h-6 w-6 items-center justify-center text-[#014BAA] hover:bg-[#DCE8FC]"
                              aria-label={`Add one more ${item.name}`}
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#014BAA]">+ Add</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Full-Height Sticky Register Cart Rail */}
        <div className="lg:sticky lg:top-[68px] lg:h-[calc(100vh-92px)] lg:self-start">
          <Panel className="flex h-full flex-col justify-between p-4 shadow-[0_2px_8px_rgba(11,15,25,0.05)]">
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E7EF] pb-3">
                <div>
                  <h2 className="text-[16px] font-bold text-[#0B0F19]">Current order</h2>
                  <p className="text-[11px] font-semibold text-[#475569]">
                    {activeOrder.tableCode ?? activeOrder.customerLabel ?? 'Counter'} · #
                    {activeOrder.orderNumber}
                  </p>
                </div>
                {!kotEnabled ? (
                  <StatusBadge tone="blue">{pricing.activeQtyTotal} items</StatusBadge>
                ) : pricing.unsentQtyTotal > 0 ? (
                  <StatusBadge tone="amber">{pricing.unsentQtyTotal} new</StatusBadge>
                ) : (
                  <StatusBadge tone="green">All sent</StatusBadge>
                )}
              </div>

              {/* Scrollable Cart Items Filling Available Register Height */}
              <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {sentItems.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                    SENT TO KITCHEN
                  </div>
                  {sentItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-[6px] border border-[#E2E7EF] bg-[#F6F8FB]/70 px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold text-[#0B0F19]">
                          {item.qty} × {item.itemName}
                          {item.variantName ? (
                            <span className="ml-1 text-[11px] font-medium text-[#667085]">
                              ({item.variantName})
                            </span>
                          ) : null}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                          <span className="font-semibold text-[#187650]">
                            KOT {String(item.kotNumber ?? 1).padStart(2, '0')}
                          </span>
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => setCancellingItemId(item.id)}
                              className="font-semibold text-[#B42318] hover:underline"
                            >
                              Cancel
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-[#0B0F19]">
                        {formatINR(item.lineTotalPaise, { stripZeroDecimals: true })}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {newItems.length > 0 ? (
                <div className="space-y-1.5">
                  {kotEnabled ? (
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#9B5A0A]">
                      <span>NEW · NEXT KOT {String(activeOrder.nextKotSequence).padStart(2, '0')}</span>
                      {pricing.heldQtyTotal > 0 ? (
                        <span className="rounded bg-[#FFF5E5] px-1.5 py-0.5 text-[10px] font-bold text-[#9B5A0A]">
                          {pricing.heldQtyTotal} held
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  {newItems.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        'rounded-[6px] border px-2.5 py-2',
                        kotEnabled && item.hold
                          ? 'border-[#D97706] bg-[#FFF5E5]/70'
                          : kotEnabled
                            ? 'border-[#F7DFB9] bg-[#FFFDF8]'
                            : 'border-[#E2E7EF] bg-[#FAFBFC]',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="truncate text-[12.5px] font-semibold text-[#0B0F19]">
                            {item.itemName}
                            {item.variantName ? (
                              <span className="ml-1 text-[11px] font-medium text-[#667085]">
                                ({item.variantName})
                              </span>
                            ) : null}
                          </span>
                          {kotEnabled && item.hold ? (
                            <span className="shrink-0 rounded bg-[#D97706] px-1 py-0.5 text-[9px] font-bold uppercase text-white">
                              HOLD
                            </span>
                          ) : null}
                        </div>
                        <span className="shrink-0 font-mono text-[12.5px] font-semibold tabular-nums text-[#0B0F19]">
                          {formatINR(item.lineTotalPaise, { stripZeroDecimals: true })}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-[5px] border border-[#E2E7EF] bg-white">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => updateNewItemQty(activeOrder.id, item.id, -1)}
                            className="flex h-6 w-6 items-center justify-center text-[#0B0F19] hover:bg-[#F6F8FB]"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[22px] text-center font-mono text-[11px] font-bold tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => updateNewItemQty(activeOrder.id, item.id, 1)}
                            className="flex h-6 w-6 items-center justify-center text-[#0B0F19] hover:bg-[#F6F8FB]"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {kotEnabled ? (
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => toggleNewItemHold(activeOrder.id, item.id)}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-bold transition-colors',
                                item.hold
                                  ? 'border-[#187650] bg-[#ECF7F0] text-[#187650] hover:bg-[#DCF2E4]'
                                  : 'border-[#E2E7EF] bg-white text-[#475569] hover:border-[#D97706] hover:text-[#9B5A0A]',
                              )}
                            >
                              {item.hold ? (
                                <>
                                  <Flame className="h-3 w-3" /> Fire
                                </>
                              ) : (
                                <>
                                  <Clock className="h-3 w-3" /> Hold
                                </>
                              )}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => removeNewItem(activeOrder.id, item.id)}
                            className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[#B42318] hover:bg-[#FFF0ED]"
                            aria-label={`Remove ${item.itemName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {activeOrder.items.filter((i) => i.state !== 'CANCELLED').length === 0 ? (
                <div className="rounded-[8px] border border-dashed border-[#E2E7EF] p-5 text-center text-[12px] text-[#667085]">
                  Tap any dish tile on the left to add it right away.
                </div>
              ) : null}
              </div>
            </div>

            <div>
              {/* Inline Subtotal, Discount & Tax Breakdown */}
            <div className="mt-3.5 space-y-1.5 border-t border-[#E2E7EF] pt-3 text-[12.5px]">
              <div className="flex justify-between">
                <span className="text-[#475569]">Subtotal · {pricing.activeQtyTotal} qty</span>
                <span className="font-mono font-semibold tabular-nums text-[#0B0F19]">
                  {formatINR(pricing.subtotalPaise)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setDiscountOpen((o) => !o)}
                  className="inline-flex items-center gap-1 font-semibold text-[#014BAA] hover:underline disabled:text-[#667085]"
                >
                  <Percent className="h-3 w-3" />
                  {pricing.discountPaise > 0
                    ? `Discount (${
                        activeOrder.discount?.type === 'PERCENT'
                          ? `${activeOrder.discount.value}%`
                          : 'Fixed'
                      })`
                    : 'Add discount'}
                </button>
                <span className="font-mono font-semibold tabular-nums text-[#187650]">
                  {pricing.discountPaise > 0 ? `−${formatINR(pricing.discountPaise)}` : '₹0.00'}
                </span>
              </div>

              {discountOpen ? (
                <div className="space-y-2 rounded-[6px] border border-[#E2E7EF] bg-[#F6F8FB] p-2.5">
                  <div className="flex gap-1.5">
                    {(['PERCENT', 'FIXED'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setDiscountType(t)}
                        className={cn(
                          'flex-1 rounded-[4px] border py-1 text-[11px] font-semibold',
                          discountType === t
                            ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                            : 'border-[#E2E7EF] bg-white text-[#475569]',
                        )}
                      >
                        {t === 'PERCENT' ? '%' : '₹'}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min="0"
                      value={discountVal}
                      onChange={(e) => {
                        setDiscountVal(e.target.value);
                        setDiscountError(null);
                      }}
                      className="h-8 w-full rounded-[4px] border border-[#E2E7EF] bg-white px-2 font-mono text-[12px]"
                    />
                    <Button size="sm" onClick={handleApplyInlineDiscount} className="min-h-[32px]">
                      Apply
                    </Button>
                  </div>
                  {discountError ? (
                    <p className="text-[11px] font-semibold text-[#B42318]">{discountError}</p>
                  ) : null}
                </div>
              ) : null}

              {activeBranch.taxConfig.gstRegistered ? (
                <div className="flex justify-between text-[#475569]">
                  <span>
                    GST ({((activeBranch.taxConfig.cgstRateBps + activeBranch.taxConfig.sgstRateBps) / 100).toFixed(0)}%)
                  </span>
                  <span className="font-mono tabular-nums">{formatINR(pricing.totalTaxPaise)}</span>
                </div>
              ) : null}

              <div className="flex items-baseline justify-between border-t border-[#E2E7EF] pt-2">
                <span className="text-[14px] font-bold text-[#0B0F19]">Total</span>
                <span className="font-mono text-[19px] font-bold tabular-nums text-[#0B0F19]">
                  {formatINR(pricing.totalPaise)}
                </span>
              </div>
            </div>

            {/* Pinned Actions */}
            <div className="mt-3.5 space-y-2">
              {kotEnabled ? (
                <Button
                  variant={allowDirectBilling ? 'secondary' : 'primary'}
                  className="w-full"
                  disabled={!canEdit || pricing.fireableQtyTotal === 0}
                  onClick={() => sendNewItemsToKitchen(activeOrder.id)}
                >
                  {pricing.fireableQtyTotal > 0
                    ? `Send ${pricing.fireableQtyTotal} new → KOT ${String(activeOrder.nextKotSequence).padStart(2, '0')}`
                    : pricing.heldQtyTotal > 0
                      ? `${pricing.heldQtyTotal} held · Fire items to send`
                      : 'All items sent to kitchen'}
                </Button>
              ) : null}
              <Button
                variant={
                  allowDirectBilling || (pricing.unsentQtyTotal === 0 && pricing.activeItemCount > 0)
                    ? 'primary'
                    : 'secondary'
                }
                className="w-full"
                disabled={
                  !canEdit ||
                  pricing.activeItemCount === 0 ||
                  (!allowDirectBilling && pricing.unsentQtyTotal > 0)
                }
                onClick={() => generateBill(activeOrder.id)}
              >
                Generate bill · {formatINR(pricing.totalPaise)}
              </Button>
              {!allowDirectBilling && pricing.unsentQtyTotal > 0 ? (
                <p className="text-center text-[11px] text-[#667085]">
                  {pricing.heldQtyTotal > 0
                    ? `${pricing.heldQtyTotal} held item(s) must be fired or removed before billing.`
                    : 'Send or remove unsent items to bill.'}
                </p>
              ) : null}
            </div>
            </div>
          </Panel>
        </div>
      </div>

      {/* Transfer Table Modal */}
      {transferModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/40 p-4 backdrop-blur-[2px]">
          <div className="max-h-[85vh] w-full max-w-[520px] overflow-y-auto rounded-[12px] border border-[#E2E7EF] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-[#0B0F19]">
                  Move {activeOrder.tableCode} to another table
                </h2>
                <p className="text-[12px] text-[#475569]">
                  Pick any free table below. KOTs and bill follow automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#475569] hover:bg-[#F6F8FB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-5">
              {tables.map((t) => {
                const isOccupied = occupiedTableIds.has(t.id);
                const isCurrent = t.id === activeOrder.tableId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={isOccupied || isCurrent}
                    onClick={() => {
                      const res = transferTable(activeOrder.id, t.id);
                      if (res.ok) setTransferModalOpen(false);
                    }}
                    className={cn(
                      'rounded-[8px] border p-2.5 text-center',
                      isCurrent
                        ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                        : isOccupied
                          ? 'border-[#E2E7EF] bg-[#F6F8FB] text-[#94A3B8] opacity-55'
                          : 'border-[#E2E7EF] bg-white text-[#0B0F19] hover:border-[#014BAA] hover:bg-[#EDF4FF]',
                    )}
                  >
                    <div className="font-mono text-[14px] font-bold">{t.code}</div>
                    <div className="text-[10px] text-[#667085]">{t.sectionName}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Sent Item Cancellation Modal */}
      {cancellingItemId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-[440px] rounded-[12px] border border-[#E2E7EF] bg-white p-6 shadow-xl">
            <h2 className="text-[18px] font-bold text-[#0B0F19]">Cancel sent item</h2>
            <p className="mt-1 text-[12px] text-[#475569]">
              A reason is required. Cancellation creates the next per-order KOT sequence; previous tickets remain unchanged.
            </p>
            <div className="mt-4">
              <label className="block text-[12px] font-semibold text-[#0B0F19]">
                Reason · required
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="mt-1.5 h-[44px] w-full rounded-[6px] border border-[#E2E7EF] px-3 text-[13px] focus:border-[#B42318] focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCancellingItemId(null)}>
                Keep item
              </Button>
              <Button
                variant="destructive"
                disabled={!cancelReason.trim()}
                onClick={() => {
                  cancelSentItem(activeOrder.id, cancellingItemId, cancelReason);
                  setCancellingItemId(null);
                }}
              >
                Cancel & create cancellation KOT
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
