export type UserRole = 'CASHIER' | 'OWNER';

export type ServiceType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';

export type OrderStatus = 'OPEN' | 'AWAITING_PAYMENT' | 'COMPLETED' | 'CANCELLED';

export type OrderItemState = 'NEW' | 'SENT' | 'CANCELLED';

export type TaxMode = 'EXCLUSIVE' | 'INCLUSIVE';

export type PaymentMethod = 'CASH' | 'UPI' | 'CARD';

export type PaymentStatus = 'SUCCESS' | 'PENDING' | 'FAILED';

export type PrinterConnection = 'LAN' | 'USB';

export type NavTab = 'POS' | 'ORDERS' | 'KOT' | 'MENU' | 'REPORTS' | 'SETTINGS';

export type PosSubView = 'HOME' | 'MENU' | 'BILLING';

export interface StaffUser {
  id: string;
  name: string;
  role: UserRole;
  pin: string;
  active: boolean;
  defaultDevice: string;
}

export interface TableSection {
  id: string;
  name: string;
  prefix: string;
  startNumber: number;
  count: number;
  seatsPerTable: number;
  tableSeats?: Record<string, number>;
}

export interface RestaurantTable {
  id: string;
  code: string;
  sectionId: string;
  sectionName: string;
  seats: number;
}

export interface ItemVariant {
  id: string;
  name: string;
  description?: string;
  pricePaise: number;
  isDefault: boolean;
}

export interface ModifierOption {
  id: string;
  name: string;
  pricePaise: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: ModifierOption[];
}

export interface MenuCategory {
  id: string;
  name: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  categoryName: string;
  pricingMode: 'DIRECT' | 'VARIANTS';
  directPricePaise?: number;
  variants?: ItemVariant[];
  modifierGroupIds: string[];
  available: boolean;
  isFavourite: boolean;
  vegType: 'VEG' | 'NON_VEG';
  supportsDecimalQty?: boolean;
}

export interface SelectedModifierSnapshot {
  modifierGroupId: string;
  optionId: string;
  name: string;
  pricePaise: number;
}

export interface OrderItem {
  id: string;
  menuItemId: string;
  itemName: string;
  variantId?: string;
  variantName?: string;
  unitBasePricePaise: number;
  modifiers: SelectedModifierSnapshot[];
  unitTotalPricePaise: number;
  qty: number;
  lineTotalPaise: number;
  notes?: string;
  hold?: boolean;
  state: OrderItemState;
  kotNumber?: number;
  sentAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
}

export interface OrderDiscount {
  type: 'PERCENT' | 'FIXED';
  value: number; // percent (e.g. 10) or paise (e.g. 10000 for ₹100)
}

export interface TaxConfig {
  gstRegistered: boolean;
  gstin: string;
  taxMode: TaxMode;
  cgstRateBps: number; // 250 = 2.5%
  sgstRateBps: number; // 250 = 2.5%
  invoicePrefix: string;
  nextInvoiceSequence: number;
}

export interface BillSnapshot {
  billNumber: string;
  invoiceNumber: string | null;
  status: 'ACTIVE' | 'CANCELLED';
  generatedAt: string;
  subtotalPaise: number;
  discountPaise: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalPaise: number;
  cancelledAt?: string;
  cancellationReason?: string;
}

export interface PaymentRecord {
  id: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amountPaise: number;
  tenderedPaise?: number;
  changePaise?: number;
  reference?: string;
  verifiedExternally?: boolean;
  recordedBy: string;
  createdAt: string;
}

export interface RefundRecord {
  id: string;
  type: 'PARTIAL' | 'FULL';
  amountPaise: number;
  reason: string;
  recordedBy: string;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  time: string;
  message: string;
  actor: string;
}

export interface DeliveryDetails {
  customerName: string;
  phone: string;
  address: string;
}

export interface Order {
  id: string;
  orderNumber: number;
  branchId: string;
  serviceType: ServiceType;
  tableId?: string;
  tableCode?: string;
  sectionName?: string;
  guestCount?: number;
  customerLabel?: string;
  deliveryDetails?: DeliveryDetails;
  status: OrderStatus;
  editingDevice: string;
  openedBy: string;
  openedAt: string;
  openedAtEpoch: number;
  businessDate: string;
  items: OrderItem[];
  discount: OrderDiscount | null;
  nextKotSequence: number;
  bill: BillSnapshot | null;
  cancelledBills: BillSnapshot[];
  payments: PaymentRecord[];
  refunds: RefundRecord[];
  activity: ActivityEvent[];
}

export interface KotTicketItem {
  orderItemId: string;
  name: string;
  variantName?: string;
  modifiersText?: string;
  notes?: string;
  qty: number;
  cancellationReason?: string;
  completed?: boolean;
}

export interface KotTicket {
  id: string;
  orderId: string;
  orderNumber: number;
  kotNumber: number;
  type: 'DISPATCH' | 'CANCELLATION';
  serviceType: ServiceType;
  contextLabel: string;
  createdAt: string;
  createdAtEpoch: number;
  printStatus: 'PRINTED' | 'PENDING' | 'FAILED';
  printMessage?: string;
  reprintCount: number;
  lastPrintedAt?: string;
  clearedFromActive: boolean;
  items: KotTicketItem[];
}

export interface PrinterSettings {
  enabled: boolean;
  connection: PrinterConnection;
  lanAddress: string;
  lanPort: number;
  paperWidthMm: 80 | 58;
  kitchenDestination: string;
  receiptPrinterName: string;
  kitchenConnected: boolean;
  receiptConnected: boolean;
}

export interface CashierLimits {
  discountPercentLimit: number;
  discountFixedLimitPaise: number;
}

export interface DeviceRecord {
  id: string;
  name: string;
  staffName: string;
  online: boolean;
  isCurrentDevice: boolean;
}

export interface RestaurantBranch {
  id: string;
  tenantName: string;
  branchName: string;
  city: string;
  address: string;
  fssaiNumber?: string;
  receiptFooter?: string;
  kotEnabled?: boolean;
  currencyCode: string;
  currencySymbol: string;
  timezone: string;
  businessDayStart: string;
  taxConfig: TaxConfig;
  printers: PrinterSettings;
  cashierLimits: CashierLimits;
  sections: TableSection[];
  devices: DeviceRecord[];
}

export interface ShiftRecord {
  id: string;
  branchId: string;
  deviceName: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  openingFloatPaise: number;
  closedAt?: string;
  countedCashPaise?: number;
  expectedCashPaise?: number;
  variancePaise?: number;
  status: 'OPEN' | 'CLOSED';
}
