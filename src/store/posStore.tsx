import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_KOTS,
  INITIAL_MENU_ITEMS,
  INITIAL_MODIFIER_GROUPS,
  INITIAL_ORDERS,
  INITIAL_STAFF,
  INITIAL_SHIFT,
  buildTablesForBranch,
} from '@/data/mockRestaurant';
import {
  calculateLineTotalPaise,
  calculateOrderPricing,
  calculatePaymentSummary,
  formatClock12h,
  getTodayIsoDate,
  validateDiscount,
} from '@/lib/pricing';
import type {
  DeliveryDetails,
  KotTicket,
  MenuCategory,
  MenuItem,
  ModifierGroup,
  NavTab,
  Order,
  OrderDiscount,
  OrderItem,
  PaymentMethod,
  PaymentStatus,
  PosSubView,
  RestaurantBranch,
  RestaurantTable,
  SelectedModifierSnapshot,
  ShiftRecord,
  StaffUser,
} from '@/types/pos';

function nowTimeStr(): string {
  return formatClock12h(new Date());
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

const LOCAL_STORAGE_KEY = 'appellopos_local_state_v1';

interface PersistedPosSnapshot {
  version: number;
  activeBranch: RestaurantBranch;
  staff: StaffUser[];
  categories: MenuCategory[];
  modifierGroups: ModifierGroup[];
  menuItems: MenuItem[];
  orders: Order[];
  kots: KotTicket[];
  seedBaselineCleared?: boolean;
}

function loadPersistedSnapshot(): PersistedPosSnapshot | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedPosSnapshot>;
    if (!parsed || !parsed.activeBranch || !Array.isArray(parsed.menuItems) || !Array.isArray(parsed.orders)) {
      return null;
    }
    return {
      version: parsed.version ?? 1,
      activeBranch: {
        ...INITIAL_BRANCHES[0],
        ...parsed.activeBranch,
        fssaiNumber: parsed.activeBranch.fssaiNumber ?? '',
        receiptFooter: parsed.activeBranch.receiptFooter ?? 'Thank you. Please visit again.',
        kotEnabled: parsed.activeBranch.kotEnabled ?? true,
      },
      staff: Array.isArray(parsed.staff) && parsed.staff.length > 0 ? parsed.staff : INITIAL_STAFF,
      categories: Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : INITIAL_CATEGORIES,
      modifierGroups: Array.isArray(parsed.modifierGroups) ? parsed.modifierGroups : INITIAL_MODIFIER_GROUPS,
      menuItems: parsed.menuItems,
      orders: parsed.orders,
      kots: Array.isArray(parsed.kots) ? parsed.kots : INITIAL_KOTS,
      seedBaselineCleared: Boolean(parsed.seedBaselineCleared),
    };
  } catch {
    return null;
  }
}

export interface AddOrderItemPayload {
  menuItem: MenuItem;
  variantId?: string;
  modifiers: SelectedModifierSnapshot[];
  qty: number;
  notes?: string;
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastNotice {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
  message: string;
  action?: ToastAction;
}

interface PosContextValue {
  // Single-restaurant & session state
  activeBranch: RestaurantBranch;
  staff: StaffUser[];
  currentUser: StaffUser;
  currentDeviceName: string;
  isPinModalOpen: boolean;
  setPinModalOpen: (open: boolean) => void;
  isScreenLocked: boolean;
  lockCounter: () => void;
  switchUserByPin: (pin: string) => { ok: boolean; error?: string };
  switchUserDirect: (staffId: string) => void;
  isOnline: boolean;
  toggleOnline: () => void;

  // Navigation
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  posSubView: PosSubView;
  setPosSubView: (view: PosSubView) => void;

  // Shift
  activeShift: ShiftRecord | null;
  closedShifts: ShiftRecord[];
  isShiftModalOpen: boolean;
  setShiftModalOpen: (open: boolean) => void;
  openShift: (openingFloatPaise: number) => void;
  closeShift: (countedCashPaise: number) => void;

  // Catalog
  categories: MenuCategory[];
  modifierGroups: ModifierGroup[];
  menuItems: MenuItem[];
  tables: RestaurantTable[];

  // Orders & KOTs
  orders: Order[];
  branchOrders: Order[];
  activeOrder: Order | null;
  isActiveOrderViewOnly: boolean;
  selectOrder: (orderId: string, targetSubView?: PosSubView) => void;
  openOrResumeTable: (tableId: string, guestCount?: number) => { resumed: boolean; viewOnly: boolean };
  releaseEmptyOrder: (orderId: string) => void;
  startTakeawayOrder: (customerLabel: string) => string;
  startDeliveryOrder: (details: DeliveryDetails) => string;
  releaseDeviceLockForDemo: (orderId: string) => void;

  // Cart & KOT actions
  addOrderItem: (orderId: string, payload: AddOrderItemPayload) => { ok: boolean; error?: string };
  updateNewItemQty: (orderId: string, itemId: string, delta: number) => void;
  decrementNewMenuItem: (orderId: string, menuItemId: string, variantId?: string) => void;
  toggleNewItemHold: (orderId: string, itemId: string) => void;
  removeNewItem: (orderId: string, itemId: string) => void;
  transferTable: (orderId: string, targetTableId: string) => { ok: boolean; error?: string };
  updateOrderGuestCount: (orderId: string, guestCount: number) => void;
  updateOrderLabel: (orderId: string, customerLabel: string) => void;
  completeAndNextOrder: () => void;
  sendNewItemsToKitchen: (orderId: string) => { ok: boolean; kotNumber?: number; error?: string };
  cancelSentItem: (orderId: string, itemId: string, reason: string) => { ok: boolean; error?: string };
  setOrderDiscount: (orderId: string, discount: OrderDiscount | null) => { ok: boolean; error?: string };

  // Billing & Payment actions
  generateBill: (orderId: string) => { ok: boolean; error?: string };
  cancelUnpaidBill: (orderId: string, reason: string) => { ok: boolean; error?: string };
  recordPayment: (
    orderId: string,
    payload: {
      method: PaymentMethod;
      status: PaymentStatus;
      amountPaise: number;
      tenderedPaise?: number;
      reference?: string;
    },
  ) => { ok: boolean; error?: string; completed?: boolean };
  recordSplitPayments: (
    orderId: string,
    entries: Array<{
      method: PaymentMethod;
      amountPaise: number;
      tenderedPaise?: number;
      reference?: string;
    }>,
  ) => { ok: boolean; error?: string; completed?: boolean };
  recordOwnerRefund: (orderId: string, amountPaise: number, reason: string) => { ok: boolean; error?: string };

  // KOT Management
  kots: KotTicket[];
  branchKots: KotTicket[];
  retryKotPrint: (kotId: string) => void;
  reprintKotDuplicate: (kotId: string) => void;
  clearKotFromActive: (kotId: string) => void;
  toggleKotItemCompleted: (kotId: string, orderItemId: string) => void;

  // Owner Backoffice & Favourite Actions
  saveMenuItem: (item: MenuItem) => void;
  deleteMenuItem: (itemId: string) => void;
  toggleMenuItemAvailability: (itemId: string) => void;
  toggleMenuItemFavourite: (itemId: string) => void;
  saveModifierGroup: (group: ModifierGroup) => void;
  addCategory: (name: string) => void;
  applyImportedItems: (items: MenuItem[]) => void;
  updateBranch: (updater: (b: RestaurantBranch) => RestaurantBranch) => void;
  saveStaffMember: (member: StaffUser) => void;
  deleteStaffMember: (staffId: string) => { ok: boolean; error?: string };

  // Local Data Persistence & Backups
  seedBaselineCleared: boolean;
  exportLocalBackupJson: () => string;
  restoreLocalBackupJson: (rawJson: string) => { ok: boolean; error?: string };
  clearTestOrders: () => void;
  resetFactoryDefaults: () => void;

  // Notifications
  toast: ToastNotice | null;
  dismissToast: () => void;
  notify: (tone: ToastNotice['tone'], message: string, action?: ToastAction) => void;
}

const PosContext = createContext<PosContextValue | null>(null);

export function PosProvider({ children }: { children: React.ReactNode }) {
  const persisted = useMemo(() => loadPersistedSnapshot(), []);

  const [activeBranch, setActiveBranch] = useState<RestaurantBranch>(
    () => persisted?.activeBranch ?? INITIAL_BRANCHES[0],
  );
  const [staff, setStaff] = useState<StaffUser[]>(() => persisted?.staff ?? INITIAL_STAFF);
  const [currentUserId, setCurrentUserId] = useState<string>(INITIAL_STAFF[0].id);
  const [isPinModalOpen, setPinModalOpen] = useState(false);
  const [isScreenLocked, setIsScreenLocked] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const [activeTab, setActiveTabState] = useState<NavTab>('POS');
  const [posSubView, setPosSubView] = useState<PosSubView>('HOME');

  const [activeShift, setActiveShift] = useState<ShiftRecord | null>(INITIAL_SHIFT);
  const [closedShifts, setClosedShifts] = useState<ShiftRecord[]>([]);
  const [isShiftModalOpen, setShiftModalOpen] = useState(false);

  const [categories, setCategories] = useState<MenuCategory[]>(
    () => persisted?.categories ?? INITIAL_CATEGORIES,
  );
  const [modifierGroups, setModifierGroups] = useState<ModifierGroup[]>(
    () => persisted?.modifierGroups ?? INITIAL_MODIFIER_GROUPS,
  );
  const [menuItems, setMenuItems] = useState<MenuItem[]>(
    () => persisted?.menuItems ?? INITIAL_MENU_ITEMS,
  );
  const [orders, setOrders] = useState<Order[]>(() => persisted?.orders ?? INITIAL_ORDERS);
  const [kots, setKots] = useState<KotTicket[]>(() => persisted?.kots ?? INITIAL_KOTS);
  const [seedBaselineCleared, setSeedBaselineCleared] = useState<boolean>(
    () => persisted?.seedBaselineCleared ?? false,
  );
  const [activeOrderId, setActiveOrderId] = useState<string | null>(
    () => (persisted?.orders ?? INITIAL_ORDERS).find((o) => o.status === 'OPEN')?.id ?? null,
  );
  const [toast, setToast] = useState<ToastNotice | null>(null);

  useEffect(() => {
    try {
      const payload: PersistedPosSnapshot = {
        version: 1,
        activeBranch,
        staff,
        categories,
        modifierGroups,
        menuItems,
        orders,
        kots,
        seedBaselineCleared,
      };
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / restricted context errors gracefully
    }
  }, [activeBranch, staff, categories, modifierGroups, menuItems, orders, kots, seedBaselineCleared]);

  const currentUser = useMemo(
    () => staff.find((s) => s.id === currentUserId) ?? staff[0],
    [staff, currentUserId],
  );
  const currentDeviceName = 'Counter 01';

  const tables = useMemo(() => buildTablesForBranch(activeBranch), [activeBranch]);

  const branchOrders = useMemo(
    () => orders.filter((o) => o.branchId === activeBranch.id),
    [orders, activeBranch.id],
  );

  const branchKots = useMemo(() => {
    const orderIds = new Set(branchOrders.map((o) => o.id));
    return kots.filter((k) => orderIds.has(k.orderId));
  }, [kots, branchOrders]);

  const activeOrder = useMemo(
    () => branchOrders.find((o) => o.id === activeOrderId) ?? null,
    [branchOrders, activeOrderId],
  );

  const isActiveOrderViewOnly = false;

  function notify(tone: ToastNotice['tone'], message: string, action?: ToastAction) {
    const id = makeId('toast');
    setToast({ id, tone, message, action });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, action ? 4800 : 3400);
  }

  function dismissToast() {
    setToast(null);
  }

  function setActiveTab(tab: NavTab) {
    if (currentUser.role === 'CASHIER' && (tab === 'MENU' || tab === 'REPORTS' || tab === 'SETTINGS')) {
      notify('warning', 'Owner access required for Menu, Reports and Settings.');
      return;
    }
    setActiveTabState(tab);
  }

  function lockCounter() {
    setIsScreenLocked(true);
    setPinModalOpen(true);
  }

  function switchUserByPin(pin: string): { ok: boolean; error?: string } {
    const match = staff.find((s) => s.pin === pin && s.active);
    if (!match) {
      return { ok: false, error: 'Invalid 4-digit PIN. Try 1111 (Cashier) or 9999 (Owner).' };
    }
    setCurrentUserId(match.id);
    setIsScreenLocked(false);
    setPinModalOpen(false);
    if (match.role === 'CASHIER' && (activeTab === 'MENU' || activeTab === 'REPORTS' || activeTab === 'SETTINGS')) {
      setActiveTabState('POS');
      setPosSubView('HOME');
    }
    notify('success', `Signed in as ${match.name} (${match.role === 'OWNER' ? 'Owner' : 'Cashier'})`);
    return { ok: true };
  }

  function switchUserDirect(staffId: string) {
    const match = staff.find((s) => s.id === staffId && s.active);
    if (!match) return;
    setCurrentUserId(match.id);
    setIsScreenLocked(false);
    setPinModalOpen(false);
    if (match.role === 'CASHIER' && (activeTab === 'MENU' || activeTab === 'REPORTS' || activeTab === 'SETTINGS')) {
      setActiveTabState('POS');
      setPosSubView('HOME');
    }
    notify('success', `Signed in as ${match.name} (${match.role === 'OWNER' ? 'Owner' : 'Cashier'})`);
  }

  function toggleOnline() {
    setIsOnline((prev) => {
      const next = !prev;
      notify(
        next ? 'success' : 'warning',
        next ? 'Connection restored · POS actions active' : 'Connection lost · Editing, dispatch and billing paused',
      );
      return next;
    });
  }

  function openShift(openingFloatPaise: number) {
    const shift: ShiftRecord = {
      id: makeId('shift'),
      branchId: activeBranch.id,
      deviceName: currentDeviceName,
      cashierId: currentUser.id,
      cashierName: currentUser.name,
      openedAt: nowTimeStr(),
      openingFloatPaise,
      status: 'OPEN',
    };
    setActiveShift(shift);
    setShiftModalOpen(false);
    notify('success', `Shift opened with float`);
  }

  function closeShift(countedCashPaise: number) {
    if (!activeShift) return;
    const cashCollectedPaise = branchOrders
      .filter((o) => o.status === 'COMPLETED')
      .flatMap((o) => o.payments)
      .filter((p) => p.method === 'CASH' && p.status === 'SUCCESS')
      .reduce((sum, p) => sum + p.amountPaise, 0);

    const expectedCashPaise = activeShift.openingFloatPaise + cashCollectedPaise;
    const closed: ShiftRecord = {
      ...activeShift,
      closedAt: nowTimeStr(),
      countedCashPaise,
      expectedCashPaise,
      variancePaise: countedCashPaise - expectedCashPaise,
      status: 'CLOSED',
    };
    setClosedShifts((prev) => [closed, ...prev]);
    setActiveShift(null);
    setShiftModalOpen(false);
    notify('success', 'Shift closed & Z-Report recorded');
  }

  function selectOrder(orderId: string, targetSubView?: PosSubView) {
    const ord = branchOrders.find((o) => o.id === orderId);
    if (!ord) return;
    setActiveOrderId(ord.id);
    setActiveTabState('POS');
    if (targetSubView) {
      setPosSubView(targetSubView);
    } else if (ord.status === 'AWAITING_PAYMENT' || ord.status === 'COMPLETED') {
      setPosSubView('BILLING');
    } else {
      setPosSubView('MENU');
    }
  }

  function getNextOrderNumber(): number {
    return orders.reduce((max, o) => Math.max(max, o.orderNumber), 1040) + 1;
  }

  function openOrResumeTable(tableId: string, guestCount = 2): { resumed: boolean; viewOnly: boolean } {
    const table = tables.find((t) => t.id === tableId);
    if (!table) return { resumed: false, viewOnly: false };

    const existing = branchOrders.find(
      (o) =>
        o.serviceType === 'DINE_IN' &&
        o.tableId === tableId &&
        (o.status === 'OPEN' || o.status === 'AWAITING_PAYMENT'),
    );

    if (existing) {
      setActiveOrderId(existing.id);
      setActiveTabState('POS');
      setPosSubView(existing.status === 'AWAITING_PAYMENT' ? 'BILLING' : 'MENU');
      return { resumed: true, viewOnly: false };
    }

    const orderNumber = getNextOrderNumber();
    const newId = `ord-${orderNumber}`;
    const time = nowTimeStr();
    const created: Order = {
      id: newId,
      orderNumber,
      branchId: activeBranch.id,
      serviceType: 'DINE_IN',
      tableId: table.id,
      tableCode: table.code,
      sectionName: table.sectionName,
      guestCount,
      status: 'OPEN',
      editingDevice: currentDeviceName,
      openedBy: currentUser.name,
      openedAt: time,
      openedAtEpoch: Date.now(),
      businessDate: getTodayIsoDate(),
      items: [],
      discount: null,
      nextKotSequence: 1,
      bill: null,
      cancelledBills: [],
      payments: [],
      refunds: [],
      activity: [{ id: makeId('ev'), time, message: `Order opened · ${table.code}`, actor: currentUser.name }],
    };

    setOrders((prev) => [created, ...prev]);
    setActiveOrderId(newId);
    setActiveTabState('POS');
    setPosSubView('MENU');
    return { resumed: false, viewOnly: false };
  }

  function startTakeawayOrder(customerLabel: string): string {
    const orderNumber = getNextOrderNumber();
    const newId = `ord-${orderNumber}`;
    const time = nowTimeStr();
    const label = customerLabel.trim() || `Guest #${orderNumber}`;
    const created: Order = {
      id: newId,
      orderNumber,
      branchId: activeBranch.id,
      serviceType: 'TAKEAWAY',
      customerLabel: label,
      status: 'OPEN',
      editingDevice: currentDeviceName,
      openedBy: currentUser.name,
      openedAt: time,
      openedAtEpoch: Date.now(),
      businessDate: getTodayIsoDate(),
      items: [],
      discount: null,
      nextKotSequence: 1,
      bill: null,
      cancelledBills: [],
      payments: [],
      refunds: [],
      activity: [{ id: makeId('ev'), time, message: `Takeaway opened · ${label}`, actor: currentUser.name }],
    };
    setOrders((prev) => [created, ...prev]);
    setActiveOrderId(newId);
    setActiveTabState('POS');
    setPosSubView('MENU');
    return newId;
  }

  function startDeliveryOrder(details: DeliveryDetails): string {
    const orderNumber = getNextOrderNumber();
    const newId = `ord-${orderNumber}`;
    const time = nowTimeStr();
    const created: Order = {
      id: newId,
      orderNumber,
      branchId: activeBranch.id,
      serviceType: 'DELIVERY',
      customerLabel: details.customerName.trim().split(' ')[0] || `Delivery #${orderNumber}`,
      deliveryDetails: details,
      status: 'OPEN',
      editingDevice: currentDeviceName,
      openedBy: currentUser.name,
      openedAt: time,
      openedAtEpoch: Date.now(),
      businessDate: getTodayIsoDate(),
      items: [],
      discount: null,
      nextKotSequence: 1,
      bill: null,
      cancelledBills: [],
      payments: [],
      refunds: [],
      activity: [
        {
          id: makeId('ev'),
          time,
          message: `Delivery opened · ${details.customerName}`,
          actor: currentUser.name,
        },
      ],
    };
    setOrders((prev) => [created, ...prev]);
    setActiveOrderId(newId);
    setActiveTabState('POS');
    setPosSubView('MENU');
    return newId;
  }

  function releaseDeviceLockForDemo(orderId: string) {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              editingDevice: currentDeviceName,
              activity: [
                {
                  id: makeId('ev'),
                  time: nowTimeStr(),
                  message: `Editing handed over to ${currentDeviceName}`,
                  actor: currentUser.name,
                },
                ...o.activity,
              ],
            }
          : o,
      ),
    );
    notify('info', 'Order active on this terminal.');
  }

  function guardEdit(order: Order | undefined): string | null {
    if (!order) return 'Order not found.';
    if (order.status !== 'OPEN') return 'Order is already billed or completed.';
    if (order.bill && order.bill.status === 'ACTIVE') {
      return 'Cancel the active unpaid bill before modifying items.';
    }
    return null;
  }

  function addOrderItem(orderId: string, payload: AddOrderItemPayload): { ok: boolean; error?: string } {
    const order = orders.find((o) => o.id === orderId);
    const err = guardEdit(order);
    if (err) {
      notify('warning', err);
      return { ok: false, error: err };
    }

    const variant =
      payload.menuItem.pricingMode === 'VARIANTS'
        ? payload.menuItem.variants?.find((v) => v.id === payload.variantId) ??
          payload.menuItem.variants?.find((v) => v.isDefault) ??
          payload.menuItem.variants?.[0]
        : undefined;

    const unitBasePricePaise =
      payload.menuItem.pricingMode === 'VARIANTS'
        ? variant?.pricePaise ?? 0
        : payload.menuItem.directPricePaise ?? 0;

    const modTotal = payload.modifiers.reduce((sum, m) => sum + m.pricePaise, 0);
    const unitTotalPricePaise = unitBasePricePaise + modTotal;
    const qty = Math.max(0.5, payload.qty);
    const lineTotalPaise = calculateLineTotalPaise(unitTotalPricePaise, qty);

    const newItem: OrderItem = {
      id: makeId('oi'),
      menuItemId: payload.menuItem.id,
      itemName: payload.menuItem.name,
      variantId: variant?.id,
      variantName: variant?.name,
      unitBasePricePaise,
      modifiers: payload.modifiers,
      unitTotalPricePaise,
      qty,
      lineTotalPaise,
      notes: payload.notes?.trim() || undefined,
      state: 'NEW',
    };

    const time = nowTimeStr();
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        // Merge identical NEW line items if no modifiers/notes differ
        const existingIdx = o.items.findIndex(
          (i) =>
            i.state === 'NEW' &&
            i.menuItemId === newItem.menuItemId &&
            i.variantId === newItem.variantId &&
            (i.notes ?? '') === (newItem.notes ?? '') &&
            JSON.stringify(i.modifiers) === JSON.stringify(newItem.modifiers),
        );
        let updatedItems: OrderItem[];
        if (existingIdx >= 0) {
          updatedItems = o.items.map((item, idx) => {
            if (idx !== existingIdx) return item;
            const mergedQty = Number((item.qty + newItem.qty).toFixed(2));
            return {
              ...item,
              qty: mergedQty,
              lineTotalPaise: calculateLineTotalPaise(item.unitTotalPricePaise, mergedQty),
            };
          });
        } else {
          updatedItems = [...o.items, newItem];
        }

        return {
          ...o,
          items: updatedItems,
          activity: [
            {
              id: makeId('ev'),
              time,
              message: `${qty} × ${payload.menuItem.name} added`,
              actor: currentUser.name,
            },
            ...o.activity,
          ],
        };
      }),
    );

    return { ok: true };
  }

  function updateNewItemQty(orderId: string, itemId: string, delta: number) {
    const order = orders.find((o) => o.id === orderId);
    const err = guardEdit(order);
    if (err) {
      notify('warning', err);
      return;
    }

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const nextItems = o.items
          .map((item) => {
            if (item.id !== itemId || item.state !== 'NEW') return item;
            const nextQty = Number((item.qty + delta).toFixed(2));
            if (nextQty <= 0) return null;
            return {
              ...item,
              qty: nextQty,
              lineTotalPaise: calculateLineTotalPaise(item.unitTotalPricePaise, nextQty),
            };
          })
          .filter((x): x is OrderItem => x !== null);
        return { ...o, items: nextItems };
      }),
    );
  }

  function removeNewItem(orderId: string, itemId: string) {
    const order = orders.find((o) => o.id === orderId);
    const err = guardEdit(order);
    if (err || !order) {
      notify('warning', err ?? 'Order not found');
      return;
    }
    const target = order.items.find((i) => i.id === itemId && i.state === 'NEW');
    if (!target) return;

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          items: o.items.filter((i) => !(i.id === itemId && i.state === 'NEW')),
        };
      }),
    );

    notify('info', `Removed ${target.itemName}`, {
      label: 'Undo',
      onClick: () => {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId ? { ...o, items: [...o.items, target] } : o,
          ),
        );
      },
    });
  }

  function decrementNewMenuItem(orderId: string, menuItemId: string, variantId?: string) {
    const order = orders.find((o) => o.id === orderId);
    const err = guardEdit(order);
    if (err || !order) {
      notify('warning', err ?? 'Order not found');
      return;
    }
    const newMatches = order.items.filter(
      (i) =>
        i.state === 'NEW' &&
        i.menuItemId === menuItemId &&
        (!variantId || i.variantId === variantId),
    );
    const target = newMatches[newMatches.length - 1];
    if (!target) return;
    if (target.qty <= 1) {
      removeNewItem(orderId, target.id);
    } else {
      updateNewItemQty(orderId, target.id, -1);
    }
  }

  function transferTable(orderId: string, targetTableId: string): { ok: boolean; error?: string } {
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.serviceType !== 'DINE_IN') {
      return { ok: false, error: 'Only dine-in orders can be transferred.' };
    }
    const targetTable = tables.find((t) => t.id === targetTableId);
    if (!targetTable) return { ok: false, error: 'Destination table not found.' };

    const occupied = branchOrders.some(
      (o) =>
        o.id !== orderId &&
        o.serviceType === 'DINE_IN' &&
        o.tableId === targetTableId &&
        (o.status === 'OPEN' || o.status === 'AWAITING_PAYMENT'),
    );
    if (occupied) {
      return { ok: false, error: `${targetTable.code} already has an active order.` };
    }

    const fromCode = order.tableCode ?? 'Table';
    const time = nowTimeStr();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              tableId: targetTable.id,
              tableCode: targetTable.code,
              sectionName: targetTable.sectionName,
              activity: [
                {
                  id: makeId('ev'),
                  time,
                  message: `Transferred ${fromCode} → ${targetTable.code}`,
                  actor: currentUser.name,
                },
                ...o.activity,
              ],
            }
          : o,
      ),
    );
    setKots((prev) =>
      prev.map((k) =>
        k.orderId === orderId
          ? { ...k, contextLabel: `${targetTable.code} · ${targetTable.sectionName} · Dine-in` }
          : k,
      ),
    );
    notify('success', `Moved order #${order.orderNumber} from ${fromCode} to ${targetTable.code}.`);
    return { ok: true };
  }

  function updateOrderGuestCount(orderId: string, guestCount: number) {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, guestCount: Math.max(1, guestCount) } : o)),
    );
  }

  function updateOrderLabel(orderId: string, customerLabel: string) {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, customerLabel: customerLabel.trim() || o.customerLabel } : o)),
    );
  }

  function completeAndNextOrder() {
    setActiveOrderId(null);
    setActiveTabState('POS');
    setPosSubView('HOME');
  }

  function releaseEmptyOrder(orderId: string) {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    const hasNonCancelledItems = order.items.some((i) => i.state !== 'CANCELLED');
    if (order.status === 'OPEN' && !hasNonCancelledItems && !order.bill && order.payments.length === 0) {
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      setActiveOrderId((cur) => (cur === orderId ? null : cur));
      notify(
        'info',
        order.tableCode
          ? `Released empty table ${order.tableCode}.`
          : `Closed empty order #${order.orderNumber}.`,
      );
    }
    setPosSubView('HOME');
  }

  function toggleNewItemHold(orderId: string, itemId: string) {
    const order = orders.find((o) => o.id === orderId);
    const err = guardEdit(order);
    if (err) {
      notify('warning', err);
      return;
    }
    setOrders((prev) =>
      prev.map((o) =>
        o.id !== orderId
          ? o
          : {
              ...o,
              items: o.items.map((i) =>
                i.id === itemId && i.state === 'NEW' ? { ...i, hold: !i.hold } : i,
              ),
            },
      ),
    );
  }

  function sendNewItemsToKitchen(orderId: string): { ok: boolean; kotNumber?: number; error?: string } {
    const order = orders.find((o) => o.id === orderId);
    const err = guardEdit(order);
    if (err || !order) {
      notify('warning', err ?? 'Order not found');
      return { ok: false, error: err ?? 'Order not found' };
    }

    const newItems = order.items.filter((i) => i.state === 'NEW' && !i.hold);
    if (newItems.length === 0) {
      const hasHeld = order.items.some((i) => i.state === 'NEW' && i.hold);
      const msg = hasHeld
        ? 'All unsent items are on Hold. Tap Fire on held items to send them.'
        : 'No new unsent items to send.';
      notify('info', msg);
      return { ok: false, error: msg };
    }

    const kotNumber = order.nextKotSequence;
    const time = nowTimeStr();
    const printers = activeBranch.printers;
    const printStatus: KotTicket['printStatus'] = !printers.enabled
      ? 'PENDING'
      : printers.kitchenConnected
        ? 'PRINTED'
        : 'FAILED';

    const contextLabel =
      order.serviceType === 'DINE_IN'
        ? `${order.tableCode} · ${order.sectionName} · Dine-in`
        : order.serviceType === 'TAKEAWAY'
          ? `Takeaway · ${order.customerLabel ?? 'Guest'}`
          : `Delivery · ${order.customerLabel ?? 'Guest'}`;

    const newKot: KotTicket = {
      id: makeId('kot'),
      orderId: order.id,
      orderNumber: order.orderNumber,
      kotNumber,
      type: 'DISPATCH',
      serviceType: order.serviceType,
      contextLabel,
      createdAt: time,
      createdAtEpoch: Date.now(),
      printStatus,
      printMessage:
        printStatus === 'FAILED' ? 'LAN printer unreachable. Ticket has been saved.' : undefined,
      reprintCount: 0,
      lastPrintedAt: printStatus === 'PRINTED' ? time : undefined,
      clearedFromActive: false,
      items: newItems.map((i) => ({
        orderItemId: i.id,
        name: i.itemName,
        variantName: i.variantName,
        modifiersText: i.modifiers.map((m) => m.name).join(' · ') || undefined,
        notes: i.notes,
        qty: i.qty,
      })),
    };

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          nextKotSequence: kotNumber + 1,
          items: o.items.map((i) =>
            i.state === 'NEW' && !i.hold ? { ...i, state: 'SENT', kotNumber, sentAt: time } : i,
          ),
          activity: [
            {
              id: makeId('ev'),
              time,
              message: `KOT ${String(kotNumber).padStart(2, '0')} ${printStatus === 'PRINTED' ? 'printed' : 'created'} (${newItems.length} lines)`,
              actor: currentUser.name,
            },
            ...o.activity,
          ],
        };
      }),
    );

    setKots((prev) => [newKot, ...prev]);
    notify(
      printStatus === 'FAILED' ? 'warning' : 'success',
      printStatus === 'FAILED'
        ? `KOT ${String(kotNumber).padStart(2, '0')} saved — printer offline, POS unaffected.`
        : `KOT ${String(kotNumber).padStart(2, '0')} sent to kitchen.`,
    );
    return { ok: true, kotNumber };
  }

  function cancelSentItem(orderId: string, itemId: string, reason: string): { ok: boolean; error?: string } {
    const order = orders.find((o) => o.id === orderId);
    const err = guardEdit(order);
    if (err || !order) {
      notify('warning', err ?? 'Order not found');
      return { ok: false, error: err ?? 'Order not found' };
    }
    const trimmed = reason.trim();
    if (!trimmed) {
      return { ok: false, error: 'A cancellation reason is required for sent items.' };
    }
    const target = order.items.find((i) => i.id === itemId && i.state === 'SENT');
    if (!target) {
      return { ok: false, error: 'Sent item not found.' };
    }

    const kotNumber = order.nextKotSequence;
    const time = nowTimeStr();
    const printers = activeBranch.printers;
    const printStatus: KotTicket['printStatus'] = !printers.enabled
      ? 'PENDING'
      : printers.kitchenConnected
        ? 'PRINTED'
        : 'FAILED';

    const contextLabel =
      order.serviceType === 'DINE_IN'
        ? `${order.tableCode} · ${order.sectionName} · Dine-in`
        : order.serviceType === 'TAKEAWAY'
          ? `Takeaway · ${order.customerLabel ?? 'Guest'}`
          : `Delivery · ${order.customerLabel ?? 'Guest'}`;

    const cancelKot: KotTicket = {
      id: makeId('kot'),
      orderId: order.id,
      orderNumber: order.orderNumber,
      kotNumber,
      type: 'CANCELLATION',
      serviceType: order.serviceType,
      contextLabel,
      createdAt: time,
      createdAtEpoch: Date.now(),
      printStatus,
      printMessage:
        printStatus === 'FAILED' ? 'LAN printer unreachable. Ticket has been saved.' : undefined,
      reprintCount: 0,
      lastPrintedAt: printStatus === 'PRINTED' ? time : undefined,
      clearedFromActive: false,
      items: [
        {
          orderItemId: target.id,
          name: target.itemName,
          variantName: target.variantName,
          qty: target.qty,
          cancellationReason: trimmed,
        },
      ],
    };

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          nextKotSequence: kotNumber + 1,
          items: o.items.map((i) =>
            i.id === itemId
              ? { ...i, state: 'CANCELLED', cancelledAt: time, cancellationReason: trimmed }
              : i,
          ),
          activity: [
            {
              id: makeId('ev'),
              time,
              message: `Cancelled ${target.qty} × ${target.itemName} (KOT ${String(kotNumber).padStart(2, '0')}): ${trimmed}`,
              actor: currentUser.name,
            },
            ...o.activity,
          ],
        };
      }),
    );
    setKots((prev) => [cancelKot, ...prev]);
    notify('info', `Cancellation KOT ${String(kotNumber).padStart(2, '0')} created.`);
    return { ok: true };
  }

  function setOrderDiscount(orderId: string, discount: OrderDiscount | null): { ok: boolean; error?: string } {
    const order = orders.find((o) => o.id === orderId);
    const err = guardEdit(order);
    if (err || !order) {
      return { ok: false, error: err ?? 'Order not found' };
    }

    const pricing = calculateOrderPricing(order.items, discount, activeBranch.taxConfig);
    const validation = validateDiscount(
      pricing.subtotalPaise,
      discount,
      currentUser.role,
      activeBranch.cashierLimits,
    );
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, discount } : o)),
    );
    return { ok: true };
  }

  function generateBill(orderId: string): { ok: boolean; error?: string } {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found' };

    const pricing = calculateOrderPricing(order.items, order.discount, activeBranch.taxConfig);
    const kotEnabled = activeBranch.kotEnabled !== false;
    const allowDirectUnkotBilling = !kotEnabled || order.serviceType !== 'DINE_IN';
    if (!allowDirectUnkotBilling && pricing.unsentQtyTotal > 0) {
      const msg = 'Send or cancel all active unsent items before billing.';
      notify('warning', msg);
      return { ok: false, error: msg };
    }
    if (pricing.activeItemCount === 0) {
      const msg = 'Cannot generate a bill for an empty order.';
      notify('warning', msg);
      return { ok: false, error: msg };
    }

    const discValidation = validateDiscount(
      pricing.subtotalPaise,
      order.discount,
      currentUser.role,
      activeBranch.cashierLimits,
    );
    if (!discValidation.valid) {
      return { ok: false, error: discValidation.error };
    }

    const billSeq = orders.reduce((n, o) => n + (o.bill ? 1 : 0) + o.cancelledBills.length, 43) + 1;
    const billNumber = `B-${getTodayIsoDate().replace(/-/g, '')}-${String(billSeq).padStart(4, '0')}`;
    const invoiceNum = activeBranch.taxConfig.gstRegistered
      ? `${activeBranch.taxConfig.invoicePrefix}${String(activeBranch.taxConfig.nextInvoiceSequence).padStart(5, '0')}`
      : null;

    const time = nowTimeStr();
    const bill = {
      billNumber,
      invoiceNumber: invoiceNum,
      status: 'ACTIVE' as const,
      generatedAt: time,
      subtotalPaise: pricing.subtotalPaise,
      discountPaise: pricing.discountPaise,
      taxableValuePaise: pricing.taxableValuePaise,
      cgstPaise: pricing.cgstPaise,
      sgstPaise: pricing.sgstPaise,
      totalPaise: pricing.totalPaise,
    };

    if (invoiceNum) {
      setActiveBranch((b) => ({
        ...b,
        taxConfig: {
          ...b.taxConfig,
          nextInvoiceSequence: b.taxConfig.nextInvoiceSequence + 1,
        },
      }));
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              bill,
              status: 'AWAITING_PAYMENT',
              activity: [
                {
                  id: makeId('ev'),
                  time,
                  message: `Bill ${billNumber} generated`,
                  actor: currentUser.name,
                },
                ...o.activity,
              ],
            }
          : o,
      ),
    );
    setPosSubView('BILLING');
    notify('success', `Immutable bill ${billNumber} generated.`);
    return { ok: true };
  }

  function cancelUnpaidBill(orderId: string, reason: string): { ok: boolean; error?: string } {
    const order = orders.find((o) => o.id === orderId);
    if (!order || !order.bill) return { ok: false, error: 'No active bill found.' };

    const paySummary = calculatePaymentSummary(order.bill.totalPaise, order.payments);
    if (paySummary.collectedPaise > 0) {
      return {
        ok: false,
        error: 'Partial payments already recorded. Unpaid bills only can be cancelled.',
      };
    }

    const trimmed = reason.trim();
    if (!trimmed) return { ok: false, error: 'Cancellation reason is required.' };

    const time = nowTimeStr();
    const archivedBill = {
      ...order.bill,
      status: 'CANCELLED' as const,
      cancelledAt: time,
      cancellationReason: trimmed,
    };

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              bill: null,
              cancelledBills: [archivedBill, ...o.cancelledBills],
              status: 'OPEN',
              activity: [
                {
                  id: makeId('ev'),
                  time,
                  message: `Bill ${archivedBill.billNumber} cancelled: ${trimmed}`,
                  actor: currentUser.name,
                },
                ...o.activity,
              ],
            }
          : o,
      ),
    );
    setPosSubView('MENU');
    notify('info', `Bill ${archivedBill.billNumber} cancelled (number retained). Returned to menu.`);
    return { ok: true };
  }

  function recordPayment(
    orderId: string,
    payload: {
      method: PaymentMethod;
      status: PaymentStatus;
      amountPaise: number;
      tenderedPaise?: number;
      reference?: string;
    },
  ): { ok: boolean; error?: string; completed?: boolean } {
    const order = orders.find((o) => o.id === orderId);
    if (!order || !order.bill) {
      return { ok: false, error: 'Generate a bill before collecting payment.' };
    }

    const summary = calculatePaymentSummary(order.bill.totalPaise, order.payments);
    if (payload.amountPaise <= 0) {
      return { ok: false, error: 'Payment amount must be greater than ₹0.' };
    }
    if (payload.status === 'SUCCESS' && payload.amountPaise > summary.remainingDuePaise) {
      return { ok: false, error: 'Amount exceeds remaining due balance.' };
    }
    if (
      payload.method === 'CASH' &&
      payload.status === 'SUCCESS' &&
      payload.tenderedPaise !== undefined &&
      payload.tenderedPaise < payload.amountPaise
    ) {
      return { ok: false, error: 'Cash tendered cannot be less than cash amount to collect.' };
    }

    const time = nowTimeStr();
    const changePaise =
      payload.method === 'CASH' && payload.tenderedPaise !== undefined
        ? Math.max(0, payload.tenderedPaise - payload.amountPaise)
        : undefined;

    const record = {
      id: makeId('pay'),
      method: payload.method,
      status: payload.status,
      amountPaise: payload.amountPaise,
      tenderedPaise: payload.tenderedPaise,
      changePaise,
      reference: payload.reference?.trim() || undefined,
      verifiedExternally: payload.method !== 'CASH' && payload.status === 'SUCCESS',
      recordedBy: currentUser.name,
      createdAt: time,
    };

    const nextPayments = [...order.payments, record];
    const nextSummary = calculatePaymentSummary(order.bill.totalPaise, nextPayments);
    const completed = nextSummary.isFullyPaid;

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              payments: nextPayments,
              status: completed ? 'COMPLETED' : 'AWAITING_PAYMENT',
              activity: [
                {
                  id: makeId('ev'),
                  time,
                  message: `${payload.method} ${payload.status} recorded`,
                  actor: currentUser.name,
                },
                ...o.activity,
              ],
            }
          : o,
      ),
    );

    if (completed) {
      notify(
        'success',
        order.tableCode
          ? `Order #${order.orderNumber} paid in full · Table ${order.tableCode} released.`
          : `Order #${order.orderNumber} paid in full.`,
      );
    } else if (payload.status !== 'SUCCESS') {
      notify('warning', `${payload.method} ${payload.status.toLowerCase()} logged · ₹0 contributed to collections.`);
    } else {
      notify('success', `Partial ${payload.method} payment recorded.`);
    }

    return { ok: true, completed };
  }

  function recordSplitPayments(
    orderId: string,
    entries: Array<{
      method: PaymentMethod;
      amountPaise: number;
      tenderedPaise?: number;
      reference?: string;
    }>,
  ): { ok: boolean; error?: string; completed?: boolean } {
    const order = orders.find((o) => o.id === orderId);
    if (!order || !order.bill) {
      return { ok: false, error: 'Generate a bill before collecting payment.' };
    }
    const validEntries = entries.filter((e) => e.amountPaise > 0);
    if (validEntries.length === 0) {
      return { ok: false, error: 'Enter at least one payment amount greater than ₹0.' };
    }

    const summary = calculatePaymentSummary(order.bill.totalPaise, order.payments);
    const batchTotalPaise = validEntries.reduce((s, e) => s + e.amountPaise, 0);
    if (batchTotalPaise > summary.remainingDuePaise) {
      return { ok: false, error: 'Combined split exceeds remaining due balance.' };
    }

    for (const entry of validEntries) {
      if (
        entry.method === 'CASH' &&
        entry.tenderedPaise !== undefined &&
        entry.tenderedPaise < entry.amountPaise
      ) {
        return { ok: false, error: 'Cash tendered cannot be less than cash amount.' };
      }
    }

    const time = nowTimeStr();
    const records = validEntries.map((entry) => {
      const changePaise =
        entry.method === 'CASH' && entry.tenderedPaise !== undefined
          ? Math.max(0, entry.tenderedPaise - entry.amountPaise)
          : undefined;
      return {
        id: makeId('pay'),
        method: entry.method,
        status: 'SUCCESS' as const,
        amountPaise: entry.amountPaise,
        tenderedPaise: entry.tenderedPaise,
        changePaise,
        reference: entry.reference?.trim() || (entry.method !== 'CASH' ? `REF-${Date.now().toString().slice(-6)}` : undefined),
        verifiedExternally: entry.method !== 'CASH',
        recordedBy: currentUser.name,
        createdAt: time,
      };
    });

    const nextPayments = [...order.payments, ...records];
    const nextSummary = calculatePaymentSummary(order.bill.totalPaise, nextPayments);
    const completed = nextSummary.isFullyPaid;
    const summaryLabel = validEntries.map((e) => e.method).join(' + ');

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              payments: nextPayments,
              status: completed ? 'COMPLETED' : 'AWAITING_PAYMENT',
              activity: [
                {
                  id: makeId('ev'),
                  time,
                  message: `Split collection (${summaryLabel}) recorded`,
                  actor: currentUser.name,
                },
                ...o.activity,
              ],
            }
          : o,
      ),
    );

    if (completed) {
      notify(
        'success',
        order.tableCode
          ? `Order #${order.orderNumber} paid in full · Table ${order.tableCode} released.`
          : `Order #${order.orderNumber} paid in full.`,
      );
    } else {
      notify('success', `Split payment (${summaryLabel}) recorded.`);
    }

    return { ok: true, completed };
  }

  function recordOwnerRefund(orderId: string, amountPaise: number, reason: string): { ok: boolean; error?: string } {
    if (currentUser.role !== 'OWNER') {
      return { ok: false, error: 'Owner access only. Cashiers cannot issue refunds.' };
    }
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'COMPLETED' || !order.bill) {
      return { ok: false, error: 'Refunds are only allowed on completed orders.' };
    }
    const summary = calculatePaymentSummary(order.bill.totalPaise, order.payments, order.refunds);
    if (amountPaise <= 0 || amountPaise > summary.maxRefundablePaise) {
      return { ok: false, error: 'Refund amount exceeds remaining refundable balance.' };
    }
    const trimmed = reason.trim();
    if (!trimmed) return { ok: false, error: 'Refund reason is required.' };

    const time = nowTimeStr();
    const refund = {
      id: makeId('ref'),
      type: amountPaise === summary.maxRefundablePaise ? ('FULL' as const) : ('PARTIAL' as const),
      amountPaise,
      reason: trimmed,
      recordedBy: currentUser.name,
      createdAt: time,
    };

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              refunds: [...o.refunds, refund],
              activity: [
                {
                  id: makeId('ev'),
                  time,
                  message: `Owner refund recorded: ${trimmed}`,
                  actor: currentUser.name,
                },
                ...o.activity,
              ],
            }
          : o,
      ),
    );
    notify('success', 'Owner refund recorded separately. Original bill unchanged.');
    return { ok: true };
  }

  function retryKotPrint(kotId: string) {
    const time = nowTimeStr();
    setKots((prev) =>
      prev.map((k) =>
        k.id === kotId
          ? {
              ...k,
              printStatus: 'PRINTED',
              printMessage: undefined,
              lastPrintedAt: time,
            }
          : k,
      ),
    );
    notify('success', 'Ticket printed using the exact same KOT number.');
  }

  function reprintKotDuplicate(kotId: string) {
    const time = nowTimeStr();
    setKots((prev) =>
      prev.map((k) =>
        k.id === kotId
          ? {
              ...k,
              printStatus: 'PRINTED',
              reprintCount: k.reprintCount + 1,
              lastPrintedAt: time,
            }
          : k,
      ),
    );
    notify('info', 'Reprinted marked DUPLICATE. KOT sequence unchanged.');
  }

  function clearKotFromActive(kotId: string) {
    const target = kots.find((k) => k.id === kotId);
    setKots((prev) =>
      prev.map((k) => (k.id === kotId ? { ...k, clearedFromActive: true } : k)),
    );
    notify(
      'info',
      target
        ? `Cleared #${target.orderNumber} · KOT ${String(target.kotNumber).padStart(2, '0')}`
        : 'Ticket cleared from kitchen queue',
      {
        label: 'Undo',
        onClick: () => {
          setKots((prev) =>
            prev.map((k) => (k.id === kotId ? { ...k, clearedFromActive: false } : k)),
          );
        },
      },
    );
  }

  function toggleKotItemCompleted(kotId: string, orderItemId: string) {
    setKots((prev) =>
      prev.map((k) =>
        k.id !== kotId
          ? k
          : {
              ...k,
              items: k.items.map((item) =>
                item.orderItemId === orderItemId
                  ? { ...item, completed: !item.completed }
                  : item,
              ),
            },
      ),
    );
  }

  function saveMenuItem(item: MenuItem) {
    setMenuItems((prev) => {
      const exists = prev.some((m) => m.id === item.id);
      return exists ? prev.map((m) => (m.id === item.id ? item : m)) : [item, ...prev];
    });
    notify('success', `Saved "${item.name}". Applies to new selections only.`);
  }

  function toggleMenuItemAvailability(itemId: string) {
    const target = menuItems.find((m) => m.id === itemId);
    setMenuItems((prev) =>
      prev.map((m) => (m.id === itemId ? { ...m, available: !m.available } : m)),
    );
    if (target) {
      notify(
        'info',
        target.available ? `${target.name} marked unavailable` : `${target.name} marked available`,
        {
          label: 'Undo',
          onClick: () => {
            setMenuItems((prev) =>
              prev.map((m) => (m.id === itemId ? { ...m, available: target.available } : m)),
            );
          },
        },
      );
    }
  }

  function toggleMenuItemFavourite(itemId: string) {
    setMenuItems((prev) =>
      prev.map((m) => (m.id === itemId ? { ...m, isFavourite: !m.isFavourite } : m)),
    );
  }

  function deleteMenuItem(itemId: string) {
    const idx = menuItems.findIndex((m) => m.id === itemId);
    if (idx < 0) return;
    const deletedItem = menuItems[idx];
    setMenuItems((prev) => prev.filter((m) => m.id !== itemId));
    notify('info', `Deleted "${deletedItem.name}" from menu.`, {
      label: 'Undo',
      onClick: () => {
        setMenuItems((prev) => {
          if (prev.some((m) => m.id === deletedItem.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(idx, next.length), 0, deletedItem);
          return next;
        });
      },
    });
  }

  function saveModifierGroup(group: ModifierGroup) {
    setModifierGroups((prev) => {
      const exists = prev.some((g) => g.id === group.id);
      return exists ? prev.map((g) => (g.id === group.id ? group : g)) : [...prev, group];
    });
    notify('success', `Saved modifier group "${group.name}".`);
  }

  function addCategory(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCategories((prev) => [
      ...prev,
      { id: makeId('cat'), name: trimmed, sortOrder: prev.length + 1 },
    ]);
    notify('success', `Added category "${trimmed}".`);
  }

  function applyImportedItems(imported: MenuItem[]) {
    setCategories((prevCats) => {
      const nextCats = [...prevCats];
      for (const item of imported) {
        const exists = nextCats.some(
          (c) =>
            c.id === item.categoryId ||
            c.name.toLowerCase() === item.categoryName.toLowerCase(),
        );
        if (!exists) {
          nextCats.push({
            id: item.categoryId,
            name: item.categoryName,
            sortOrder: nextCats.length + 1,
          });
        }
      }
      return nextCats;
    });
    setMenuItems((prev) => {
      const next = [...prev];
      for (const item of imported) {
        const idx = next.findIndex((m) => m.name.toLowerCase() === item.name.toLowerCase());
        if (idx >= 0) next[idx] = { ...next[idx], ...item, id: next[idx].id };
        else next.unshift(item);
      }
      return next;
    });
    notify(
      'success',
      `Imported ${imported.length} menu ${imported.length === 1 ? 'item' : 'items'}.`,
    );
  }

  function updateBranch(updater: (b: RestaurantBranch) => RestaurantBranch) {
    setActiveBranch((b) => updater(b));
  }

  function saveStaffMember(member: StaffUser) {
    setStaff((prev) => {
      const exists = prev.some((s) => s.id === member.id);
      return exists ? prev.map((s) => (s.id === member.id ? member : s)) : [...prev, member];
    });
    notify('success', `Saved staff member "${member.name}".`);
  }

  function deleteStaffMember(staffId: string): { ok: boolean; error?: string } {
    if (staffId === currentUser.id) {
      const msg = 'Cannot remove the currently signed-in account.';
      notify('warning', msg);
      return { ok: false, error: msg };
    }
    const idx = staff.findIndex((s) => s.id === staffId);
    if (idx < 0) return { ok: false, error: 'Staff member not found.' };

    const target = staff[idx];
    if (target.role === 'OWNER' && target.active) {
      const otherOwners = staff.filter(
        (s) => s.id !== staffId && s.role === 'OWNER' && s.active,
      );
      if (otherOwners.length === 0) {
        const msg = 'At least one active Owner account is required.';
        notify('warning', msg);
        return { ok: false, error: msg };
      }
    }

    setStaff((prev) => prev.filter((s) => s.id !== staffId));
    notify('info', `Removed "${target.name}" from staff.`, {
      label: 'Undo',
      onClick: () => {
        setStaff((prev) => {
          if (prev.some((s) => s.id === target.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(idx, next.length), 0, target);
          return next;
        });
      },
    });
    return { ok: true };
  }

  function exportLocalBackupJson(): string {
    return JSON.stringify(
      {
        app: 'AppelloPOS',
        version: 1,
        exportedAt: new Date().toISOString(),
        data: {
          activeBranch,
          staff,
          categories,
          modifierGroups,
          menuItems,
          orders,
          kots,
          seedBaselineCleared,
        },
      },
      null,
      2,
    );
  }

  function restoreLocalBackupJson(rawJson: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(rawJson) as { data?: Partial<PersistedPosSnapshot> };
      const data = parsed?.data;
      if (
        !data ||
        !data.activeBranch ||
        !Array.isArray(data.menuItems) ||
        !Array.isArray(data.orders)
      ) {
        return { ok: false, error: 'Invalid backup file structure.' };
      }
      setActiveBranch({
        ...INITIAL_BRANCHES[0],
        ...data.activeBranch,
        fssaiNumber: data.activeBranch.fssaiNumber ?? '',
        receiptFooter: data.activeBranch.receiptFooter ?? 'Thank you. Please visit again.',
        kotEnabled: data.activeBranch.kotEnabled ?? true,
      });
      if (Array.isArray(data.staff) && data.staff.length > 0) {
        setStaff(data.staff);
      }
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
      }
      if (Array.isArray(data.modifierGroups)) {
        setModifierGroups(data.modifierGroups);
      }
      setMenuItems(data.menuItems);
      setOrders(data.orders);
      setKots(Array.isArray(data.kots) ? data.kots : []);
      setSeedBaselineCleared(Boolean(data.seedBaselineCleared));
      setActiveOrderId(null);
      notify('success', 'Local backup restored successfully.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not read backup file. Upload a valid AppelloPOS JSON backup.' };
    }
  }

  function clearTestOrders() {
    setOrders([]);
    setKots([]);
    setActiveOrderId(null);
    setSeedBaselineCleared(true);
    notify('success', 'Test orders cleared. Ready for live counter service.');
  }

  function resetFactoryDefaults() {
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setActiveBranch(INITIAL_BRANCHES[0]);
    setStaff(INITIAL_STAFF);
    setCategories(INITIAL_CATEGORIES);
    setModifierGroups(INITIAL_MODIFIER_GROUPS);
    setMenuItems(INITIAL_MENU_ITEMS);
    setOrders(INITIAL_ORDERS);
    setKots(INITIAL_KOTS);
    setSeedBaselineCleared(false);
    setActiveOrderId('ord-1042');
    notify('info', 'Restored sample defaults.');
  }

  const value: PosContextValue = {
    activeBranch,
    staff,
    currentUser,
    currentDeviceName,
    isPinModalOpen,
    setPinModalOpen,
    isScreenLocked,
    lockCounter,
    switchUserByPin,
    switchUserDirect,
    isOnline,
    toggleOnline,
    activeTab,
    setActiveTab,
    posSubView,
    setPosSubView,
    activeShift,
    closedShifts,
    isShiftModalOpen,
    setShiftModalOpen,
    openShift,
    closeShift,
    categories,
    modifierGroups,
    menuItems,
    tables,
    orders,
    branchOrders,
    activeOrder,
    isActiveOrderViewOnly,
    selectOrder,
    openOrResumeTable,
    releaseEmptyOrder,
    startTakeawayOrder,
    startDeliveryOrder,
    releaseDeviceLockForDemo,
    addOrderItem,
    updateNewItemQty,
    decrementNewMenuItem,
    toggleNewItemHold,
    removeNewItem,
    transferTable,
    updateOrderGuestCount,
    updateOrderLabel,
    completeAndNextOrder,
    sendNewItemsToKitchen,
    cancelSentItem,
    setOrderDiscount,
    generateBill,
    cancelUnpaidBill,
    recordPayment,
    recordSplitPayments,
    recordOwnerRefund,
    kots,
    branchKots,
    retryKotPrint,
    reprintKotDuplicate,
    clearKotFromActive,
    toggleKotItemCompleted,
    saveMenuItem,
    deleteMenuItem,
    toggleMenuItemAvailability,
    toggleMenuItemFavourite,
    saveModifierGroup,
    addCategory,
    applyImportedItems,
    updateBranch,
    saveStaffMember,
    deleteStaffMember,
    seedBaselineCleared,
    exportLocalBackupJson,
    restoreLocalBackupJson,
    clearTestOrders,
    resetFactoryDefaults,
    toast,
    dismissToast,
    notify,
  };

  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
}

export function usePos(): PosContextValue {
  const ctx = useContext(PosContext);
  if (!ctx) throw new Error('usePos must be used within PosProvider');
  return ctx;
}
