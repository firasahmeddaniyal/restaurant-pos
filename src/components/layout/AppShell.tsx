import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  ChefHat,
  ClipboardList,
  HardDrive,
  Lock,
  Settings,
  Store,
  X,
} from 'lucide-react';
import { usePos } from '@/store/posStore';
import { formatClock12h, formatDisplayDateWithWeekday } from '@/lib/pricing';
import { cn } from '@/components/ui/Primitives';
import type { NavTab } from '@/types/pos';
import { PinSwitchModal } from './PinSwitchModal';

const CORE_NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'POS', label: 'POS', icon: Store },
  { id: 'ORDERS', label: 'Orders', icon: ClipboardList },
  { id: 'KOT', label: 'Kitchen / KOT', icon: ChefHat },
];

const OWNER_NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'MENU', label: 'Menu', icon: BookOpen },
  { id: 'REPORTS', label: 'Reports', icon: BarChart3 },
  { id: 'SETTINGS', label: 'Settings', icon: Settings },
];

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activeBranch,
    currentUser,
    isPinModalOpen,
    setPinModalOpen,
    lockCounter,
    activeTab,
    setActiveTab,
    setPosSubView,
    branchKots,
    toast,
    dismissToast,
  } = usePos();

  const [clockLabel, setClockLabel] = useState(() => formatClock12h(new Date()));
  const [dateLabel, setDateLabel] = useState(() => formatDisplayDateWithWeekday(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setClockLabel(formatClock12h(now));
      setDateLabel(formatDisplayDateWithWeekday(now));
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const activeKotCount = branchKots.filter((k) => !k.clearedFromActive).length;
  const isOwner = currentUser.role === 'OWNER';
  const kotEnabled = activeBranch.kotEnabled !== false;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isPinModalOpen || !e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === '1') {
        e.preventDefault();
        setPosSubView('HOME');
        setActiveTab('POS');
      } else if (key === '2') {
        e.preventDefault();
        setActiveTab('ORDERS');
      } else if (key === '3' && kotEnabled) {
        e.preventDefault();
        setActiveTab('KOT');
      } else if (key === '4' && isOwner) {
        e.preventDefault();
        setActiveTab('MENU');
      } else if (key === '5' && isOwner) {
        e.preventDefault();
        setActiveTab('REPORTS');
      } else if (key === '6' && isOwner) {
        e.preventDefault();
        setActiveTab('SETTINGS');
      } else if (key === 'l') {
        e.preventDefault();
        lockCounter();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPinModalOpen, kotEnabled, isOwner, lockCounter, setActiveTab, setPosSubView]);
  const visibleCoreNav = CORE_NAV_ITEMS.filter((item) => kotEnabled || item.id !== 'KOT');
  const mobileNavItems = [
    { id: 'POS' as NavTab, label: 'POS', icon: Store },
    { id: 'ORDERS' as NavTab, label: 'Orders', icon: ClipboardList },
    ...(kotEnabled ? [{ id: 'KOT' as NavTab, label: 'KOT', icon: ChefHat }] : []),
    {
      id: (isOwner ? 'REPORTS' : 'POS') as NavTab,
      label: isOwner ? 'Owner' : 'Lock',
      icon: isOwner ? BarChart3 : Lock,
    },
  ];

  return (
    <>
      <div
        inert={isPinModalOpen}
        className="flex min-h-screen bg-[#F6F8FB] text-[#0B0F19]"
      >
      {/* Left Navigation Sidebar — Single-restaurant focused, clean multinational layout */}
      <aside className="sticky top-0 hidden h-screen w-[212px] shrink-0 flex-col justify-between overflow-y-auto border-r border-[#E2E7EF] bg-white px-4 py-4 lg:flex">
        <div>
          {/* Brand + Single-Restaurant Name & City (Option A: clean plain text) */}
          <div className="border-b border-[#E2E7EF] px-1 pb-3.5">
            <div className="text-[20px] font-bold tracking-tight text-[#0B0F19]">
              Appello<span className="text-[#014BAA]">POS</span>
            </div>
            <div className="mt-1 text-[11.5px] font-semibold text-[#475569]">
              {activeBranch.tenantName} · {activeBranch.city || activeBranch.branchName}
            </div>
          </div>

          {/* Service Navigation (Uniform 4-side pill borders) */}
          <nav className="mt-4 space-y-1" aria-label="Main navigation">
            {visibleCoreNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'POS' && activeTab === 'POS') {
                      setPosSubView('HOME');
                    }
                    setActiveTab(item.id);
                  }}
                  className={cn(
                    'flex min-h-[40px] w-full items-center justify-between rounded-[8px] border px-3 text-[12.5px]',
                    isActive
                      ? 'border-[#C7DCF9] bg-[#EDF4FF] font-bold text-[#014BAA]'
                      : 'border-transparent font-medium text-[#0B0F19] hover:bg-[#F6F8FB]',
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={cn(
                        'h-4 w-4',
                        isActive ? 'text-[#014BAA]' : 'text-[#475569]',
                      )}
                    />
                    {item.label}
                  </span>
                  {item.id === 'KOT' && activeKotCount > 0 ? (
                    <span
                      className={cn(
                        'rounded-[4px] px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                        isActive ? 'bg-[#014BAA] text-white' : 'bg-[#FFF5E5] text-[#9B5A0A]',
                      )}
                    >
                      {activeKotCount}
                    </span>
                  ) : null}
                </button>
              );
            })}

            {isOwner ? (
              <div className="pt-4">
                <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                  Owner workspace
                </div>
                <div className="space-y-1">
                  {OWNER_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={cn(
                          'flex min-h-[38px] w-full items-center gap-2.5 rounded-[8px] border px-3 text-[12.5px]',
                          isActive
                            ? 'border-[#C7DCF9] bg-[#EDF4FF] font-bold text-[#014BAA]'
                            : 'border-transparent font-medium text-[#0B0F19] hover:bg-[#F6F8FB]',
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4',
                            isActive ? 'text-[#014BAA]' : 'text-[#475569]',
                          )}
                        />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </nav>
        </div>

        {/* Clean Simplified User & Lock Footer (Shift removed) */}
        <div className="space-y-2.5 border-t border-[#E2E7EF] pt-3.5">
          <div className="flex items-center gap-2.5 px-0.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EDF4FF] text-[11px] font-bold text-[#014BAA]">
              {getInitials(currentUser.name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold text-[#0B0F19]">
                {currentUser.name}
              </p>
              <p className="truncate text-[11px] text-[#667085]">
                {isOwner ? 'Owner' : 'Cashier'}
              </p>
            </div>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#E2E7EF] bg-[#F6F8FB] px-2 text-[11px] font-semibold text-[#014BAA] hover:bg-[#EDF4FF]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
              Switch
            </button>
            <button
              type="button"
              onClick={lockCounter}
              title="Lock counter"
              aria-label="Lock counter"
              className="flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-[6px] border border-[#E2E7EF] bg-white px-2 text-[11px] font-semibold text-[#475569] hover:bg-[#F6F8FB] hover:text-[#0B0F19]"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" />
              Lock
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        {/* Top Operational Bar (52px) */}
        <header className="sticky top-0 z-20 flex min-h-[52px] flex-wrap items-center justify-between gap-2 border-b border-[#E2E7EF] bg-white px-4 py-2 lg:px-7">
          <div className="flex items-center gap-3">
            <span className="text-[16px] font-bold text-[#0B0F19] lg:hidden">
              Appello<span className="text-[#014BAA]">POS</span>
            </span>
            <span className="hidden text-[12px] font-medium text-[#475569] sm:inline">
              {dateLabel} · {clockLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#E2E7EF] bg-[#F6F8FB] px-2.5 text-[11px] font-semibold text-[#0B0F19] lg:hidden"
            >
              <span>{currentUser.name.split(' ')[0]}</span>
              <span className="text-[#014BAA]">↗</span>
            </button>

            <div className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#C6E8D4] bg-[#ECF7F0] px-2.5 text-[11px] font-semibold text-[#187650]">
              <HardDrive className="h-3.5 w-3.5" />
              <span>Local · Ready</span>
            </div>
          </div>
        </header>

        {/* Active Screen */}
        <main className="mx-auto w-full max-w-[1240px] flex-1 p-4 lg:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className={cn(
          'fixed bottom-0 left-0 right-0 z-30 grid border-t border-[#E2E7EF] bg-white lg:hidden',
          kotEnabled ? 'grid-cols-4' : 'grid-cols-3',
        )}
      >
        {mobileNavItems.map((item, idx) => {
          const Icon = item.icon;
          const isLockTrigger = idx === mobileNavItems.length - 1 && !isOwner;
          const isActive = !isLockTrigger && activeTab === item.id;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (isLockTrigger) lockCounter();
                else setActiveTab(item.id);
              }}
              className={cn(
                'flex min-h-[56px] flex-col items-center justify-center gap-1 text-[10px] font-semibold',
                isActive ? 'text-[#014BAA]' : 'text-[#667085]',
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Optimistic Toast Feedback with Optional Undo */}
      {toast ? (
        <div className="fixed bottom-20 right-4 z-50 max-w-sm lg:bottom-5 lg:right-6">
          <div
            className={cn(
              'flex items-center justify-between gap-3 rounded-[8px] border px-4 py-3 text-[12px] font-semibold shadow-lg',
              toast.tone === 'success' && 'border-[#C6E8D4] bg-[#ECF7F0] text-[#187650]',
              toast.tone === 'warning' && 'border-[#F7DFB9] bg-[#FFF5E5] text-[#9B5A0A]',
              toast.tone === 'danger' && 'border-[#F8D0C8] bg-[#FFF0ED] text-[#B42318]',
              toast.tone === 'info' && 'border-[#D3E3FD] bg-[#EDF4FF] text-[#014BAA]',
            )}
          >
            <span>{toast.message}</span>
            <div className="flex items-center gap-1.5">
              {toast.action ? (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    dismissToast();
                  }}
                  className="rounded-[4px] bg-white px-2 py-1 text-[11px] font-bold text-[#014BAA] shadow-xs hover:bg-[#F6F8FB]"
                >
                  {toast.action.label}
                </button>
              ) : null}
              <button
                type="button"
                onClick={dismissToast}
                className="rounded p-0.5 hover:bg-black/5"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}
      </div>

      <PinSwitchModal />
    </>
  );
}
