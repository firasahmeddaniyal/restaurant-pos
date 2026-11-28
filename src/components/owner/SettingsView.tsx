import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Database,
  Download,
  FileText,
  LayoutGrid,
  Percent,
  Plus,
  Printer,
  RotateCcw,
  Store,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { usePos } from '@/store/posStore';
import { getTodayIsoDate } from '@/lib/pricing';
import { Button, StatusBadge, cn } from '@/components/ui/Primitives';
import type { StaffUser, TableSection, TaxMode, UserRole } from '@/types/pos';

type SettingsSectionId =
  | 'RESTAURANT'
  | 'TAX'
  | 'PRINTERS'
  | 'STAFF'
  | 'TABLES'
  | 'BACKUP'
  | 'LEGAL';

function IOSSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-[28px] w-[50px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#014BAA]',
        checked ? 'bg-[#34C759]' : 'bg-[#CBD5E1]',
      )}
    >
      <span
        className={cn(
          'inline-block h-[24px] w-[24px] rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-[22px]' : 'translate-x-0',
        )}
      />
    </button>
  );
}

export function SettingsView() {
  const {
    activeBranch,
    staff,
    currentUser,
    menuItems,
    branchOrders,
    updateBranch,
    saveStaffMember,
    deleteStaffMember,
    notify,
    exportLocalBackupJson,
    restoreLocalBackupJson,
    clearTestOrders,
    resetFactoryDefaults,
    isPinModalOpen,
  } = usePos();

  const [selectedSection, setSelectedSection] = useState<SettingsSectionId>('RESTAURANT');

  const [restName, setRestName] = useState(activeBranch.tenantName);
  const [city, setCity] = useState(activeBranch.city);
  const [address, setAddress] = useState(activeBranch.address);
  const [fssaiNumber, setFssaiNumber] = useState(activeBranch.fssaiNumber ?? '');
  const [receiptFooter, setReceiptFooter] = useState(
    activeBranch.receiptFooter ?? 'Thank you. Please visit again.',
  );

  const [gstRegistered, setGstRegistered] = useState(activeBranch.taxConfig.gstRegistered);
  const [gstin, setGstin] = useState(activeBranch.taxConfig.gstin);
  const [taxMode, setTaxMode] = useState<TaxMode>(activeBranch.taxConfig.taxMode);
  const [cgstPct, setCgstPct] = useState(String(activeBranch.taxConfig.cgstRateBps / 100));
  const [sgstPct, setSgstPct] = useState(String(activeBranch.taxConfig.sgstRateBps / 100));

  const [printerConn, setPrinterConn] = useState(activeBranch.printers.connection);
  const [lanAddr, setLanAddr] = useState(activeBranch.printers.lanAddress);
  const [paperWidth, setPaperWidth] = useState<80 | 58>(activeBranch.printers.paperWidthMm);
  const [kitchenOnline, setKitchenOnline] = useState(activeBranch.printers.kitchenConnected);
  const [kotEnabled, setKotEnabled] = useState(activeBranch.kotEnabled !== false);

  // Staff & PIN Form State
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);

  // Editable Table Sections & Per-Table Seats State
  const [sectionsDraft, setSectionsDraft] = useState<TableSection[]>(activeBranch.sections);
  const [expandedSeatsSectionId, setExpandedSeatsSectionId] = useState<string | null>(null);

  // Backup / Data Safety State
  const [confirmClearOrders, setConfirmClearOrders] = useState(false);
  const [confirmFactoryReset, setConfirmFactoryReset] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  function syncDraftFromBranch() {
    setRestName(activeBranch.tenantName);
    setCity(activeBranch.city);
    setAddress(activeBranch.address);
    setFssaiNumber(activeBranch.fssaiNumber ?? '');
    setReceiptFooter(activeBranch.receiptFooter ?? 'Thank you. Please visit again.');
    setGstRegistered(activeBranch.taxConfig.gstRegistered);
    setGstin(activeBranch.taxConfig.gstin);
    setTaxMode(activeBranch.taxConfig.taxMode);
    setCgstPct(String(activeBranch.taxConfig.cgstRateBps / 100));
    setSgstPct(String(activeBranch.taxConfig.sgstRateBps / 100));
    setPrinterConn(activeBranch.printers.connection);
    setLanAddr(activeBranch.printers.lanAddress);
    setPaperWidth(activeBranch.printers.paperWidthMm);
    setKitchenOnline(activeBranch.printers.kitchenConnected);
    setKotEnabled(activeBranch.kotEnabled !== false);
    setSectionsDraft(activeBranch.sections);
  }

  useEffect(() => {
    syncDraftFromBranch();
  }, [activeBranch]);

  function renumberSections(list: TableSection[]): TableSection[] {
    let cursor = 1;
    return list.map((sec) => {
      const updated = { ...sec, startNumber: cursor };
      cursor += Math.max(1, sec.count);
      return updated;
    });
  }

  function hasActiveTablesRemoved(nextSections: TableSection[]): boolean {
    const allowedIds = new Set<string>();
    for (const sec of nextSections) {
      for (let i = 0; i < sec.count; i++) {
        const num = sec.startNumber + i;
        allowedIds.add(`${activeBranch.id}-${sec.prefix}${String(num).padStart(2, '0')}`);
      }
    }
    return branchOrders.some(
      (o) =>
        o.serviceType === 'DINE_IN' &&
        (o.status === 'OPEN' || o.status === 'AWAITING_PAYMENT') &&
        o.tableId &&
        !allowedIds.has(o.tableId),
    );
  }

  function persistSettings(overrideGstRegistered?: boolean, overrideKotEnabled?: boolean) {
    const nextGst = overrideGstRegistered ?? gstRegistered;
    const nextKot = overrideKotEnabled ?? kotEnabled;
    const normalizedSections = renumberSections(
      sectionsDraft.map((s) => ({
        ...s,
        name: s.name.trim() || 'Section',
        prefix: (s.prefix.trim().toUpperCase() || 'T').slice(0, 2),
        count: Math.max(1, Math.min(40, s.count)),
        seatsPerTable: Math.max(1, Math.min(16, s.seatsPerTable)),
      })),
    );

    if (hasActiveTablesRemoved(normalizedSections)) {
      notify(
        'warning',
        'Cannot remove or shrink a section that currently has occupied tables.',
      );
      return;
    }

    setSectionsDraft(normalizedSections);
    updateBranch((b) => {
      const nextCity = city.trim() || b.city;
      return {
        ...b,
        tenantName: restName.trim() || b.tenantName,
        city: nextCity,
        branchName: nextCity,
        address: address.trim() || b.address,
        fssaiNumber: fssaiNumber.trim(),
        receiptFooter: receiptFooter.trim() || 'Thank you. Please visit again.',
        kotEnabled: nextKot,
        taxConfig: {
        ...b.taxConfig,
        gstRegistered: nextGst,
        gstin,
        taxMode,
        cgstRateBps: Math.max(0, Math.round((Number(cgstPct) || 0) * 100)),
        sgstRateBps: Math.max(0, Math.round((Number(sgstPct) || 0) * 100)),
      },
      printers: {
        ...b.printers,
        connection: printerConn,
        lanAddress: lanAddr,
        paperWidthMm: paperWidth,
        kitchenConnected: kitchenOnline,
      },
        sections: normalizedSections,
      };
    });
    notify('success', 'Settings saved.');
  }

  function openNewStaffForm() {
    setStaffError(null);
    setEditingStaff({
      id: `staff-${Date.now().toString(36)}`,
      name: '',
      role: 'CASHIER',
      pin: '',
      active: true,
      defaultDevice: 'Counter 01',
    });
  }

  function handleSaveStaffMember() {
    if (!editingStaff) return;
    const trimmedName = editingStaff.name.trim();
    const trimmedPin = editingStaff.pin.trim();
    if (!trimmedName) {
      setStaffError('Staff name is required.');
      return;
    }
    if (!/^\d{4}$/.test(trimmedPin)) {
      setStaffError('PIN must be exactly 4 digits.');
      return;
    }
    const duplicatePin = staff.some((s) => s.id !== editingStaff.id && s.pin === trimmedPin);
    if (duplicatePin) {
      setStaffError(`PIN ${trimmedPin} is already used by another staff member.`);
      return;
    }
    saveStaffMember({ ...editingStaff, name: trimmedName, pin: trimmedPin });
    setEditingStaff(null);
    setStaffError(null);
  }

  const totalTaxPct = ((Number(cgstPct) || 0) + (Number(sgstPct) || 0)).toFixed(1);
  const totalTables = sectionsDraft.reduce((s, sec) => s + Math.max(1, sec.count), 0);

  const hasUnsavedChanges = useMemo(() => {
    const normalizedDraft = renumberSections(
      sectionsDraft.map((s) => ({
        ...s,
        name: s.name.trim() || 'Section',
        prefix: (s.prefix.trim().toUpperCase() || 'T').slice(0, 2),
        count: Math.max(1, Math.min(40, s.count)),
        seatsPerTable: Math.max(1, Math.min(16, s.seatsPerTable)),
      })),
    );
    return (
      (restName.trim() || activeBranch.tenantName) !== activeBranch.tenantName ||
      (city.trim() || activeBranch.city) !== activeBranch.city ||
      (address.trim() || activeBranch.address) !== activeBranch.address ||
      fssaiNumber.trim() !== (activeBranch.fssaiNumber ?? '') ||
      (receiptFooter.trim() || 'Thank you. Please visit again.') !==
        (activeBranch.receiptFooter ?? 'Thank you. Please visit again.') ||
      gstRegistered !== activeBranch.taxConfig.gstRegistered ||
      gstin !== activeBranch.taxConfig.gstin ||
      taxMode !== activeBranch.taxConfig.taxMode ||
      Math.max(0, Math.round((Number(cgstPct) || 0) * 100)) !==
        activeBranch.taxConfig.cgstRateBps ||
      Math.max(0, Math.round((Number(sgstPct) || 0) * 100)) !==
        activeBranch.taxConfig.sgstRateBps ||
      kotEnabled !== (activeBranch.kotEnabled !== false) ||
      printerConn !== activeBranch.printers.connection ||
      lanAddr !== activeBranch.printers.lanAddress ||
      paperWidth !== activeBranch.printers.paperWidthMm ||
      kitchenOnline !== activeBranch.printers.kitchenConnected ||
      JSON.stringify(normalizedDraft) !== JSON.stringify(activeBranch.sections)
    );
  }, [
    activeBranch,
    restName,
    city,
    address,
    fssaiNumber,
    receiptFooter,
    gstRegistered,
    gstin,
    taxMode,
    cgstPct,
    sgstPct,
    kotEnabled,
    printerConn,
    lanAddr,
    paperWidth,
    kitchenOnline,
    sectionsDraft,
  ]);

  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (isPinModalOpen) return;
    if (e.key === 'Escape' && editingStaff) {
      e.preventDefault();
      setEditingStaff(null);
      setStaffError(null);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (hasUnsavedChanges) {
        persistSettings();
      }
    }
  };

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      keyHandlerRef.current(e);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const uniformTextInputClass =
    'w-full sm:w-[320px] rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-3 py-2 text-left text-[13px] font-medium text-[#0B0F19] focus:border-[#014BAA] focus:bg-white focus:outline-none';
  const uniformCompactInputClass =
    'w-[120px] rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-3 py-2 text-left font-mono text-[13px] font-semibold text-[#0B0F19] focus:border-[#014BAA] focus:bg-white focus:outline-none';

  const navRows: Array<{
    id: SettingsSectionId;
    label: string;
    summary: string;
    icon: React.ComponentType<{ className?: string }>;
    iconBg: string;
  }> = [
    {
      id: 'RESTAURANT',
      label: 'Restaurant',
      summary: restName,
      icon: Store,
      iconBg: 'bg-[#007AFF]',
    },
    {
      id: 'TAX',
      label: 'Tax & GST',
      summary: gstRegistered ? `${totalTaxPct}%` : 'Off',
      icon: Percent,
      iconBg: 'bg-[#34C759]',
    },
    {
      id: 'PRINTERS',
      label: 'Kitchen & Printers',
      summary: `${kotEnabled ? 'KOT' : 'Direct'} · ${paperWidth}mm`,
      icon: Printer,
      iconBg: 'bg-[#64748B]',
    },
    {
      id: 'STAFF',
      label: 'Staff & PINs',
      summary: `${staff.filter((s) => s.active).length} active`,
      icon: Users,
      iconBg: 'bg-[#5856D6]',
    },
    {
      id: 'TABLES',
      label: 'Table sections',
      summary: `${totalTables} tables`,
      icon: LayoutGrid,
      iconBg: 'bg-[#FF9500]',
    },
    {
      id: 'BACKUP',
      label: 'Backup & Data',
      summary: `${branchOrders.length} orders`,
      icon: Database,
      iconBg: 'bg-[#0D9488]',
    },
    {
      id: 'LEGAL',
      label: 'Legal & License',
      summary: 'v1.0 Local',
      icon: FileText,
      iconBg: 'bg-[#475569]',
    },
  ];

  const activeTitle = navRows.find((r) => r.id === selectedSection)?.label ?? 'Settings';

  return (
    <div className="space-y-5">
      {/* Clean iPad/Mac Split Settings Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#0B0F19]">Settings</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedChanges ? (
            <>
              <StatusBadge tone="amber">Unsaved changes</StatusBadge>
              <Button size="sm" variant="secondary" onClick={syncDraftFromBranch}>
                Discard
              </Button>
            </>
          ) : null}
          <Button
            size="sm"
            disabled={!hasUnsavedChanges}
            onClick={() => persistSettings()}
          >
            Save changes
          </Button>
        </div>
      </div>

      {/* Split Layout: Left iPhone-Style Grouped Menu Card | Right Focused Detail Sections */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[310px_1fr]">
        {/* Left iOS Grouped Navigation Card */}
        <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
          <div className="divide-y divide-[#F1F5F9]">
            {navRows.map((row) => {
              const Icon = row.icon;
              const selected = selectedSection === row.id;
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedSection(row.id)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
                    selected ? 'bg-[#EDF4FF]' : 'bg-white hover:bg-[#F8FAFC]',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-white',
                        row.iconBg,
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span
                      className={cn(
                        'whitespace-nowrap text-[13.5px]',
                        selected ? 'font-bold text-[#014BAA]' : 'font-medium text-[#0B0F19]',
                      )}
                    >
                      {row.label}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="max-w-[96px] truncate text-[12px] text-[#667085]">
                      {row.summary}
                    </span>
                    <ChevronRight
                      className={cn(
                        'h-4 w-4 shrink-0',
                        selected ? 'text-[#014BAA]' : 'text-[#94A3B8]',
                      )}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Detail Panel in Clean iOS Grouped List Style */}
        <div className="space-y-4">
          <div className="px-1">
            <h2 className="text-[17px] font-bold text-[#0B0F19]">{activeTitle}</h2>
          </div>

          {selectedSection === 'RESTAURANT' ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                <div className="divide-y divide-[#F1F5F9] text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <label className="font-medium text-[#0B0F19]">Restaurant name</label>
                    <input
                      type="text"
                      value={restName}
                      onChange={(e) => setRestName(e.target.value)}
                      className={cn(uniformTextInputClass, 'font-semibold')}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <label className="font-medium text-[#0B0F19]">City</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className={cn(uniformTextInputClass, 'font-semibold')}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <label className="font-medium text-[#0B0F19]">Address</label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className={uniformTextInputClass}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <label className="font-medium text-[#0B0F19]">FSSAI License No.</label>
                      <p className="text-[11px] text-[#667085]">Optional · prints on receipts</p>
                    </div>
                    <input
                      type="text"
                      maxLength={14}
                      placeholder="14-digit FSSAI number"
                      value={fssaiNumber}
                      onChange={(e) => setFssaiNumber(e.target.value)}
                      className={cn(uniformTextInputClass, 'font-mono')}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <label className="font-medium text-[#0B0F19]">Receipt footer note</label>
                    <input
                      type="text"
                      value={receiptFooter}
                      onChange={(e) => setReceiptFooter(e.target.value)}
                      className={uniformTextInputClass}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="font-medium text-[#0B0F19]">Currency</span>
                    <span className="text-[13px] text-[#667085]">
                      {activeBranch.currencyCode} ({activeBranch.currencySymbol})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="font-medium text-[#0B0F19]">Time zone</span>
                    <span className="text-[13px] text-[#667085]">{activeBranch.timezone}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {selectedSection === 'TAX' ? (
            <div className="space-y-4">
              {/* Primary Tax Enable / Disable Grouped Row */}
              <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                  <div>
                    <p className="text-[14px] font-semibold text-[#0B0F19]">
                      Enable tax configuration (GST)
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#667085]">
                      {gstRegistered
                        ? 'Tax is added/calculated on orders, bills, and thermal receipts.'
                        : 'Tax is disabled — all bills and receipts calculate ₹0 tax.'}
                    </p>
                  </div>
                  <IOSSwitch
                    checked={gstRegistered}
                    onChange={setGstRegistered}
                    label="Enable tax configuration"
                  />
                </div>
              </div>

              {gstRegistered ? (
                <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                  <div className="divide-y divide-[#F1F5F9] text-[13px]">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <label className="font-medium text-[#0B0F19]">GSTIN</label>
                      <input
                        type="text"
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value)}
                        className={cn(uniformTextInputClass, 'font-mono font-semibold')}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="font-medium text-[#0B0F19]">Pricing tax mode</span>
                      <div className="inline-flex rounded-[7px] border border-[#E2E7EF] bg-[#F6F8FB] p-0.5">
                        {(['EXCLUSIVE', 'INCLUSIVE'] as TaxMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setTaxMode(mode)}
                            className={cn(
                              'rounded-[5px] px-3 py-1 text-[12px] font-semibold',
                              taxMode === mode
                                ? 'bg-white text-[#014BAA] shadow-xs'
                                : 'text-[#667085] hover:text-[#0B0F19]',
                            )}
                          >
                            {mode === 'EXCLUSIVE' ? 'Exclusive' : 'Inclusive'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <label className="font-medium text-[#0B0F19]">CGST %</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={cgstPct}
                        onChange={(e) => setCgstPct(e.target.value)}
                        className={uniformCompactInputClass}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <label className="font-medium text-[#0B0F19]">SGST %</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={sgstPct}
                        onChange={(e) => setSgstPct(e.target.value)}
                        className={uniformCompactInputClass}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="font-medium text-[#0B0F19]">Next invoice number</span>
                      <span className="font-mono text-[12.5px] font-semibold text-[#667085]">
                        {activeBranch.taxConfig.invoicePrefix}
                        {String(activeBranch.taxConfig.nextInvoiceSequence).padStart(5, '0')}
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {selectedSection === 'PRINTERS' ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                  <div>
                    <p className="font-medium text-[#0B0F19]">Use Kitchen Order Tickets (KOT)</p>
                    <p className="text-[11px] text-[#667085]">
                      {kotEnabled
                        ? 'Dine-in tables dispatch KOTs before billing; Takeaway & Delivery can bill directly'
                        : 'Direct billing mode — Kitchen / KOT hidden and orders bill directly from cart'}
                    </p>
                  </div>
                  <IOSSwitch
                    checked={kotEnabled}
                    onChange={setKotEnabled}
                    label="Use Kitchen Order Tickets (KOT)"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                <div className="divide-y divide-[#F1F5F9] text-[13px]">
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="font-medium text-[#0B0F19]">Connection type</span>
                    <div className="inline-flex rounded-[7px] border border-[#E2E7EF] bg-[#F6F8FB] p-0.5">
                      {(['LAN', 'USB'] as const).map((conn) => (
                        <button
                          key={conn}
                          type="button"
                          onClick={() => setPrinterConn(conn)}
                          className={cn(
                            'rounded-[5px] px-3 py-1 text-[12px] font-semibold',
                            printerConn === conn
                              ? 'bg-white text-[#014BAA] shadow-xs'
                              : 'text-[#667085]',
                          )}
                        >
                          {conn}
                        </button>
                      ))}
                    </div>
                  </div>
                  {kotEnabled ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <label className="font-medium text-[#0B0F19]">Kitchen printer IP</label>
                      <input
                        type="text"
                        value={lanAddr}
                        onChange={(e) => setLanAddr(e.target.value)}
                        className={cn(uniformTextInputClass, 'font-mono')}
                      />
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <label className="font-medium text-[#0B0F19]">Thermal paper width</label>
                    <select
                      value={paperWidth}
                      onChange={(e) => setPaperWidth(Number(e.target.value) as 80 | 58)}
                      className={uniformCompactInputClass}
                    >
                      <option value={80}>80 mm</option>
                      <option value={58}>58 mm</option>
                    </select>
                  </div>
                  {kotEnabled ? (
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="font-medium text-[#0B0F19]">Kitchen printer online</span>
                      <IOSSwitch
                        checked={kitchenOnline}
                        onChange={setKitchenOnline}
                        label="Kitchen printer online"
                      />
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="font-medium text-[#0B0F19]">Receipt test print</p>
                      <p className="text-[11px] text-[#667085]">
                        {activeBranch.printers.receiptPrinterName}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        notify(
                          kotEnabled && !kitchenOnline ? 'warning' : 'success',
                          kotEnabled && !kitchenOnline
                            ? 'Test print failed — kitchen printer offline. POS billing remains active.'
                            : `Test print sent to ${printerConn === 'USB' ? 'USB Counter Printer' : `${lanAddr}:${activeBranch.printers.lanPort}`} (${paperWidth} mm).`,
                        )
                      }
                    >
                      <Printer className="h-3.5 w-3.5" /> Test print
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {selectedSection === 'STAFF' ? (
            <div className="space-y-4">
              {/* Staff List + Inline Add / Edit (Full cashier access — no discount cap card) */}
              <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                <div className="flex items-center justify-between border-b border-[#F1F5F9] px-4 py-3">
                  <span className="text-[13px] font-semibold text-[#0B0F19]">
                    Staff accounts & PINs
                  </span>
                  <Button size="sm" variant="secondary" onClick={openNewStaffForm}>
                    <UserPlus className="h-3.5 w-3.5" /> Add staff
                  </Button>
                </div>

                {editingStaff ? (
                  <div className="space-y-3 border-b border-[#E2E7EF] bg-[#EDF4FF]/40 p-4 text-[12px]">
                    <p className="font-bold text-[#0B0F19]">
                      {staff.some((s) => s.id === editingStaff.id)
                        ? 'Edit staff member'
                        : 'New staff member'}
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        autoFocus
                        value={editingStaff.name}
                        onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveStaffMember();
                          }
                        }}
                        placeholder="Full name"
                        className="h-9 rounded-[6px] border border-[#E2E7EF] bg-white px-2.5 text-[12px]"
                      />
                      <select
                        value={editingStaff.role}
                        onChange={(e) =>
                          setEditingStaff({ ...editingStaff, role: e.target.value as UserRole })
                        }
                        className="h-9 rounded-[6px] border border-[#E2E7EF] bg-white px-2.5 text-[12px]"
                      >
                        <option value="CASHIER">Cashier</option>
                        <option value="OWNER">Owner</option>
                      </select>
                      <input
                        type="text"
                        maxLength={4}
                        value={editingStaff.pin}
                        onChange={(e) =>
                          setEditingStaff({
                            ...editingStaff,
                            pin: e.target.value.replace(/\D/g, '').slice(0, 4),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveStaffMember();
                          }
                        }}
                        placeholder="4-digit PIN"
                        className="h-9 rounded-[6px] border border-[#E2E7EF] bg-white px-2.5 font-mono text-[12px]"
                      />
                    </div>
                    {staffError ? <p className="font-semibold text-[#B42318]">{staffError}</p> : null}
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#0B0F19]">
                        <input
                          type="checkbox"
                          checked={editingStaff.active}
                          onChange={(e) =>
                            setEditingStaff({ ...editingStaff, active: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-[#CBD5E1]"
                        />
                        Active login enabled
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        {staff.some((s) => s.id === editingStaff.id) ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={
                              editingStaff.id === currentUser.id ||
                              (editingStaff.role === 'OWNER' &&
                                editingStaff.active &&
                                staff.filter(
                                  (m) => m.id !== editingStaff.id && m.role === 'OWNER' && m.active,
                                ).length === 0)
                            }
                            onClick={() => {
                              const res = deleteStaffMember(editingStaff.id);
                              if (res.ok) {
                                setEditingStaff(null);
                                setStaffError(null);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditingStaff(null);
                            setStaffError(null);
                          }}
                        >
                          Cancel
                        </Button>
                        <Button size="sm" onClick={handleSaveStaffMember}>
                          Save staff
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="divide-y divide-[#F1F5F9]">
                  {staff.map((s) => {
                    const isSelf = s.id === currentUser.id;
                    const isLastOwner =
                      s.role === 'OWNER' &&
                      s.active &&
                      staff.filter((m) => m.id !== s.id && m.role === 'OWNER' && m.active).length === 0;
                    const cannotRemove = isSelf || isLastOwner;

                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]"
                      >
                        <div>
                          <p className="font-semibold text-[#0B0F19]">
                            {s.name}{' '}
                            <span className="font-normal text-[#667085]">
                              · {s.role === 'OWNER' ? 'Owner' : 'Cashier'}
                              {isSelf ? ' · You' : ''}
                            </span>
                          </p>
                          <p className="font-mono text-[11px] text-[#667085]">PIN {s.pin}</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <StatusBadge tone={s.active ? 'green' : 'neutral'}>
                            {s.active ? 'Active' : 'Disabled'}
                          </StatusBadge>
                          <button
                            type="button"
                            onClick={() => {
                              setStaffError(null);
                              setEditingStaff({ ...s });
                            }}
                            className="rounded px-2 py-1 text-[12px] font-semibold text-[#014BAA] hover:bg-[#EDF4FF]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={cannotRemove}
                            title={
                              isSelf
                                ? 'Cannot remove currently active account'
                                : isLastOwner
                                  ? 'At least one active Owner is required'
                                  : `Remove ${s.name}`
                            }
                            onClick={() => {
                              const res = deleteStaffMember(s.id);
                              if (res.ok && editingStaff?.id === s.id) {
                                setEditingStaff(null);
                                setStaffError(null);
                              }
                            }}
                            aria-label={`Remove ${s.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] text-[#B42318] hover:bg-[#FFF0ED] disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {selectedSection === 'TABLES' ? (
            <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] px-4 py-3">
                <p className="text-[12px] text-[#667085]">
                  Adjust sections & capacity, then click Save changes above.
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const nextNum = sectionsDraft.reduce((s, sec) => s + sec.count, 1);
                    setSectionsDraft((prev) => [
                      ...prev,
                      {
                        id: `sec-${Date.now().toString(36)}`,
                        name: 'Patio',
                        prefix: 'T',
                        startNumber: nextNum,
                        count: 4,
                        seatsPerTable: 4,
                      },
                    ]);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add section
                </Button>
              </div>

              <div className="divide-y divide-[#F1F5F9]">
                {renumberSections(sectionsDraft).map((sec, idx) => {
                  const end = sec.startNumber + Math.max(1, sec.count) - 1;
                  const isExpanded = expandedSeatsSectionId === sec.id;
                  const seatCycle = [2, 4, 6, 8];
                  const customSeatCount = Object.values(sec.tableSeats ?? {}).filter(
                    (v) => v !== sec.seatsPerTable,
                  ).length;

                  return (
                    <div key={sec.id} className="px-4 py-3 text-[12px]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="text"
                            value={sec.name}
                            onChange={(e) =>
                              setSectionsDraft((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, name: e.target.value } : item,
                                ),
                              )
                            }
                            aria-label="Section name"
                            className="h-9 w-32 rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-2.5 font-semibold text-[#0B0F19] focus:border-[#014BAA] focus:bg-white focus:outline-none"
                          />
                          <span className="font-mono text-[11px] text-[#667085]">
                            {sec.prefix}
                            {String(sec.startNumber).padStart(2, '0')}–{sec.prefix}
                            {String(end).padStart(2, '0')}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <label className="flex items-center gap-1.5 text-[#475569]">
                            Tables
                            <input
                              type="number"
                              min="1"
                              max="40"
                              value={sec.count}
                              onChange={(e) =>
                                setSectionsDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          count: Math.max(1, Math.min(40, Number(e.target.value) || 1)),
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className="h-8 w-14 rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-2 font-mono font-semibold text-[#0B0F19]"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-[#475569]">
                            Default
                            <input
                              type="number"
                              min="1"
                              max="16"
                              value={sec.seatsPerTable}
                              onChange={(e) =>
                                setSectionsDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          seatsPerTable: Math.max(
                                            1,
                                            Math.min(16, Number(e.target.value) || 2),
                                          ),
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className="h-8 w-14 rounded-[6px] border border-[#E2E7EF] bg-[#FAFBFC] px-2 font-mono font-semibold text-[#0B0F19]"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSeatsSectionId((cur) => (cur === sec.id ? null : sec.id))
                            }
                            className={cn(
                              'h-8 rounded-[6px] border px-2.5 text-[11px] font-semibold',
                              isExpanded || customSeatCount > 0
                                ? 'border-[#C7DCF9] bg-[#EDF4FF] text-[#014BAA]'
                                : 'border-[#E2E7EF] bg-[#FAFBFC] text-[#475569] hover:bg-white',
                            )}
                          >
                            {isExpanded
                              ? 'Done'
                              : customSeatCount > 0
                                ? `Seats (${customSeatCount} custom)`
                                : 'Edit seats'}
                          </button>
                          <button
                            type="button"
                            disabled={sectionsDraft.length <= 1}
                            onClick={() =>
                              setSectionsDraft((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove ${sec.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[#B42318] hover:bg-[#FFF0ED] disabled:opacity-35"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {isExpanded ? (
                        <div className="mt-3 rounded-[8px] border border-[#E2E7EF] bg-[#FAFBFC] p-3">
                          <p className="mb-2 text-[11px] text-[#667085]">
                            Tap any table to cycle seats (2 → 4 → 6 → 8). Highlighted tables use custom seats:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from({ length: Math.max(1, sec.count) }, (_, tIdx) => {
                              const num = sec.startNumber + tIdx;
                              const code = `${sec.prefix}${String(num).padStart(2, '0')}`;
                              const curSeats = sec.tableSeats?.[code] ?? sec.seatsPerTable;
                              const isCustom = curSeats !== sec.seatsPerTable;

                              return (
                                <button
                                  key={code}
                                  type="button"
                                  onClick={() => {
                                    const nextIdx = (seatCycle.indexOf(curSeats) + 1) % seatCycle.length;
                                    const nextSeats = seatCycle[nextIdx] ?? 4;
                                    setSectionsDraft((prev) =>
                                      prev.map((item, i) => {
                                        if (i !== idx) return item;
                                        const nextMap = { ...(item.tableSeats ?? {}) };
                                        if (nextSeats === item.seatsPerTable) {
                                          delete nextMap[code];
                                        } else {
                                          nextMap[code] = nextSeats;
                                        }
                                        return { ...item, tableSeats: nextMap };
                                      }),
                                    );
                                  }}
                                  className={cn(
                                    'inline-flex items-center gap-1 rounded-[6px] border px-2.5 py-1 font-mono text-[11px] font-semibold',
                                    isCustom
                                      ? 'border-[#93B8F2] bg-[#EDF4FF] text-[#014BAA]'
                                      : 'border-[#E2E7EF] bg-white text-[#0B0F19] hover:border-[#014BAA]',
                                  )}
                                >
                                  <span>{code}</span>
                                  <span className="text-[#667085]">·</span>
                                  <span>{curSeats}p</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {selectedSection === 'BACKUP' ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                <div className="divide-y divide-[#F1F5F9] text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div>
                      <p className="font-medium text-[#0B0F19]">Download local backup</p>
                      <p className="text-[11px] text-[#667085]">
                        Save menu ({menuItems.length} items), orders ({branchOrders.length}), staff PINs &amp; settings as JSON
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const json = exportLocalBackupJson();
                        const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `appellopos-backup-${getTodayIsoDate()}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        notify('success', 'Downloaded local POS backup JSON.');
                      }}
                    >
                      <Download className="h-3.5 w-3.5" /> Export JSON
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div>
                      <p className="font-medium text-[#0B0F19]">Restore from backup</p>
                      <p className="text-[11px] text-[#667085]">
                        Import an AppelloPOS <span className="font-mono">.json</span> backup file
                      </p>
                      {backupError ? (
                        <p className="mt-1 text-[11px] font-semibold text-[#B42318]">
                          {backupError}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <input
                        ref={backupInputRef}
                        type="file"
                        accept=".json,application/json"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setBackupError(null);
                          const text = await file.text();
                          const res = restoreLocalBackupJson(text);
                          if (!res.ok) setBackupError(res.error ?? 'Restore failed.');
                        }}
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => backupInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5" /> Restore JSON
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                <div className="divide-y divide-[#F1F5F9] text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div>
                      <p className="font-medium text-[#0B0F19]">Clear sample orders &amp; start fresh</p>
                      <p className="text-[11px] text-[#667085]">
                        Wipes test orders, KOTs, and today’s test totals while keeping menu, tables &amp; GST settings
                      </p>
                    </div>
                    {!confirmClearOrders ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setConfirmClearOrders(true)}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Clear orders
                      </Button>
                    ) : (
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setConfirmClearOrders(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            clearTestOrders();
                            setConfirmClearOrders(false);
                          }}
                        >
                          Confirm clear
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div>
                      <p className="font-medium text-[#0B0F19]">Restore factory defaults</p>
                      <p className="text-[11px] text-[#667085]">
                        Resets all local storage data back to initial installation state
                      </p>
                    </div>
                    {!confirmFactoryReset ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setConfirmFactoryReset(true)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Reset all
                      </Button>
                    ) : (
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setConfirmFactoryReset(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            resetFactoryDefaults();
                            setConfirmFactoryReset(false);
                          }}
                        >
                          Confirm reset
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {selectedSection === 'LEGAL' ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-[12px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]">
                <div className="divide-y divide-[#F1F5F9] text-[13px]">
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="font-medium text-[#0B0F19]">Edition</span>
                    <span className="font-mono text-[12px] font-semibold text-[#475569]">
                      AppelloPOS · Local Counter v1.0.0
                    </span>
                  </div>
                  <div className="px-4 py-3.5">
                    <p className="font-semibold text-[#0B0F19]">
                      1. Single-Location Local Software License
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                      Licensed strictly for single-restaurant on-premise operation on this counter
                      installation. Copying, sublicensing, or redistributing this software without
                      prior written authorization is prohibited.
                    </p>
                  </div>
                  <div className="px-4 py-3.5">
                    <p className="font-semibold text-[#0B0F19]">
                      2. &ldquo;As-Is&rdquo; Handover &amp; Limitation of Liability
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                      Provided &ldquo;as-is&rdquo; upon local installation and handover. After
                      installation, the vendor assumes no ongoing maintenance, uptime SLA, or
                      liability for operating system updates, hardware/printer failure, power
                      interruptions, data loss, or indirect business damages.
                    </p>
                  </div>
                  <div className="px-4 py-3.5">
                    <p className="font-semibold text-[#0B0F19]">
                      3. Local Data Privacy &amp; Tax Responsibility
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                      All menus, orders, customer entries, and financial records remain strictly
                      local to this terminal; zero operational data is transmitted externally. The
                      restaurant owner holds sole responsibility for verifying GST/CGST/SGST rates,
                      GSTIN &amp; FSSAI accuracy, statutory tax filings, and periodic local backups.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
