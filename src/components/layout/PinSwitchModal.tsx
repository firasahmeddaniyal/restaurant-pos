import { useLayoutEffect, useRef, useState } from 'react';
import { Delete, FileText, Lock, X } from 'lucide-react';
import { usePos } from '@/store/posStore';
import { Button } from '@/components/ui/Primitives';

export function PinSwitchModal() {
  const {
    isPinModalOpen,
    isScreenLocked,
    setPinModalOpen,
    currentUser,
    switchUserByPin,
  } = usePos();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);

  const pinRef = useRef('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  function updatePin(next: string) {
    pinRef.current = next;
    setPin(next);
  }

  function applyDigits(rawDigits: string) {
    setError(null);
    const digits = rawDigits.replace(/\D/g, '').slice(0, 4);
    updatePin(digits);
    if (digits.length === 4) {
      const res = switchUserByPin(digits);
      if (res.ok) {
        updatePin('');
        setShowTerms(false);
      } else {
        setError(res.error ?? 'Invalid PIN');
        updatePin('');
      }
    }
  }

  function handleDigit(d: string) {
    if (pinRef.current.length >= 4) return;
    applyDigits(pinRef.current + d);
  }

  function handleBackspace() {
    setError(null);
    updatePin(pinRef.current.slice(0, -1));
  }

  function clearPin() {
    updatePin('');
    setError(null);
  }

  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (showTerms) {
        setShowTerms(false);
        window.setTimeout(() => pinInputRef.current?.focus({ preventScroll: true }), 0);
      } else if (!isScreenLocked) {
        clearPin();
        setPinModalOpen(false);
      }
      return;
    }

    if (showTerms) {
      if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    const fromPinInput = e.target === pinInputRef.current;

    if (/^[0-9]$/.test(e.key)) {
      if (!fromPinInput) {
        e.preventDefault();
        e.stopPropagation();
        handleDigit(e.key);
        pinInputRef.current?.focus({ preventScroll: true });
      }
    } else if (e.key === 'Backspace') {
      if (!fromPinInput) {
        e.preventDefault();
        e.stopPropagation();
        handleBackspace();
        pinInputRef.current?.focus({ preventScroll: true });
      }
    } else if (e.key === 'Delete' || e.key.toLowerCase() === 'c') {
      e.preventDefault();
      e.stopPropagation();
      clearPin();
      pinInputRef.current?.focus({ preventScroll: true });
    } else if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  useLayoutEffect(() => {
    if (!isPinModalOpen) {
      updatePin('');
      setError(null);
      return;
    }

    const active = document.activeElement as HTMLElement | null;
    if (active && (!dialogRef.current || !dialogRef.current.contains(active))) {
      active.blur();
    }
    if (showTerms) {
      dialogRef.current?.focus({ preventScroll: true });
    } else {
      pinInputRef.current?.focus({ preventScroll: true });
    }

    function onKeyDown(e: KeyboardEvent) {
      keyHandlerRef.current(e);
    }

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isPinModalOpen, showTerms]);

  if (!isPinModalOpen) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/40 p-4 backdrop-blur-[2px] outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-switch-title"
    >
      <div className="w-full max-w-[420px] rounded-[12px] border border-[#E2E7EF] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#EDF4FF] text-[#014BAA]">
              {showTerms ? <FileText className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <h2 id="pin-switch-title" className="text-[18px] font-bold text-[#0B0F19]">
                {showTerms
                  ? 'License & Terms'
                  : isScreenLocked
                    ? 'Counter locked'
                    : 'Switch staff session'}
              </h2>
              <p className="text-[12px] text-[#475569]">
                {showTerms
                  ? 'Local single-restaurant installation'
                  : 'Enter your 4-digit staff or owner PIN.'}
              </p>
            </div>
          </div>
          {!isScreenLocked && !showTerms ? (
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError(null);
                setShowTerms(false);
                setPinModalOpen(false);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[#475569] hover:bg-[#F6F8FB]"
              aria-label="Close PIN switcher"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>

        {showTerms ? (
          <div className="mt-4 space-y-3 text-[12px] leading-relaxed text-[#475569]">
            <div className="rounded-[8px] border border-[#E2E7EF] bg-[#FAFBFC] p-3.5 space-y-2">
              <p className="font-semibold text-[#0B0F19]">Single-Location Local License</p>
              <p>
                Installed locally for sole restaurant operation on an &ldquo;as-is&rdquo; basis
                without ongoing SaaS hosting, warranty, or remote support liability after handover.
              </p>
              <p className="font-semibold text-[#0B0F19] pt-1">Data &amp; Tax Responsibility</p>
              <p>
                All orders, menus, and billing history stay strictly on this terminal. The business
                owner is responsible for local backups, GST configuration, FSSAI details, and tax
                filings.
              </p>
            </div>
            <div className="flex justify-end">
              <Button size="sm" variant="secondary" onClick={() => setShowTerms(false)}>
                Back to PIN
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* PIN dots */}
            <div
              className="relative mt-5 flex flex-col items-center"
              onClick={() => pinInputRef.current?.focus({ preventScroll: true })}
            >
              <input
                ref={pinInputRef}
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label="Enter 4-digit PIN"
                value={pin}
                onChange={(e) => applyDigits(e.target.value)}
                className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0"
              />
              <div className="flex items-center gap-3">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`flex h-12 w-12 items-center justify-center rounded-[8px] border text-[20px] font-bold transition-colors ${
                      pin.length > idx
                        ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                        : 'border-[#E2E7EF] bg-[#F6F8FB] text-[#667085]'
                    }`}
                  >
                    {pin.length > idx ? '•' : ''}
                  </div>
                ))}
              </div>
              {error ? (
                <p className="mt-2.5 text-[12px] font-medium text-[#B42318]">{error}</p>
              ) : (
                <p className="mt-2.5 text-[11px] text-[#667085]">
                  Signed in now:{' '}
                  <span className="font-semibold text-[#0B0F19]">{currentUser.name}</span>
                </p>
              )}
            </div>

            {/* 3x4 keypad */}
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigit(digit)}
                  className="h-12 rounded-[8px] border border-[#E2E7EF] bg-white font-mono text-[18px] font-semibold text-[#0B0F19] transition-colors hover:bg-[#F6F8FB] active:bg-[#EDF4FF]"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={clearPin}
                className="h-12 rounded-[8px] border border-[#E2E7EF] bg-[#F6F8FB] text-[12px] font-semibold text-[#475569] hover:bg-[#E9EDF3]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="h-12 rounded-[8px] border border-[#E2E7EF] bg-white font-mono text-[18px] font-semibold text-[#0B0F19] transition-colors hover:bg-[#F6F8FB] active:bg-[#EDF4FF]"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                className="flex h-12 items-center justify-center rounded-[8px] border border-[#E2E7EF] bg-[#F6F8FB] text-[#475569] hover:bg-[#E9EDF3]"
                aria-label="Backspace"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#E2E7EF] pt-3">
              <button
                type="button"
                onClick={() => setShowTerms(true)}
                className="text-[11px] font-medium text-[#667085] hover:text-[#014BAA] hover:underline"
              >
                Terms &amp; License
              </button>
              {!isScreenLocked ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPin('');
                    setError(null);
                    setPinModalOpen(false);
                  }}
                >
                  Cancel
                </Button>
              ) : (
                <span className="text-[11px] text-[#667085]">Enter 4-digit PIN to resume</span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
