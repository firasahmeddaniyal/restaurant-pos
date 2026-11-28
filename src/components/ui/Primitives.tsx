import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: Array<string | undefined | null | false>) {
  return twMerge(clsx(inputs));
}

export type BadgeTone = 'blue' | 'green' | 'amber' | 'red' | 'neutral';

const BADGE_STYLES: Record<BadgeTone, string> = {
  blue: 'bg-[#EDF4FF] text-[#014BAA]',
  green: 'bg-[#ECF7F0] text-[#187650]',
  amber: 'bg-[#FFF5E5] text-[#9B5A0A]',
  red: 'bg-[#FFF0ED] text-[#B42318]',
  neutral: 'bg-[#F6F8FB] text-[#475569] border border-[#E2E7EF]',
};

export function StatusBadge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] px-2 py-1 text-[11px] font-semibold leading-none whitespace-nowrap',
        BADGE_STYLES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function VegIndicator({ type }: { type: 'VEG' | 'NON_VEG' }) {
  const isVeg = type === 'VEG';
  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-vegetarian'}
      className={cn(
        'inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[2px] border',
        isVeg ? 'border-[#187650]' : 'border-[#B42318]',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          isVeg ? 'bg-[#187650]' : 'bg-[#B42318]',
        )}
      />
    </span>
  );
}

const CALLOUT_STYLES: Record<'blue' | 'amber' | 'red' | 'green', string> = {
  blue: 'bg-[#EDF4FF] text-[#0B0F19] border-[#D3E3FD]',
  amber: 'bg-[#FFF5E5] text-[#0B0F19] border-[#F7DFB9]',
  red: 'bg-[#FFF0ED] text-[#0B0F19] border-[#F8D0C8]',
  green: 'bg-[#ECF7F0] text-[#0B0F19] border-[#C6E8D4]',
};

const CALLOUT_TITLE_COLORS: Record<'blue' | 'amber' | 'red' | 'green', string> = {
  blue: 'text-[#014BAA]',
  amber: 'text-[#9B5A0A]',
  red: 'text-[#B42318]',
  green: 'text-[#187650]',
};

export function GuidanceCallout({
  tone = 'blue',
  title,
  body,
  action,
  className,
}: {
  tone?: 'blue' | 'amber' | 'red' | 'green';
  title: string;
  body: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-[6px] border p-3.5', CALLOUT_STYLES[tone], className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className={cn('text-[12px] font-semibold leading-snug', CALLOUT_TITLE_COLORS[tone])}>
            {title}
          </p>
          <p className="text-[12px] leading-relaxed text-[#475569]">{body}</p>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </div>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'destructive' | 'ghost';
  size?: 'md' | 'sm';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-[6px] font-semibold transition-transform duration-75 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#014BAA] whitespace-nowrap';
  const sizing = size === 'sm' ? 'min-h-[38px] px-3 text-[12px]' : 'min-h-[44px] px-4 text-[13px]';
  const variants = {
    primary: disabled
      ? 'bg-[#E9EDF3] text-[#667085] border border-[#E9EDF3]'
      : 'bg-[#014BAA] text-white border border-[#014BAA] hover:bg-[#003A85]',
    secondary: disabled
      ? 'bg-[#F6F8FB] text-[#667085] border border-[#E2E7EF]'
      : 'bg-white text-[#0B0F19] border border-[#E2E7EF] hover:bg-[#F6F8FB] hover:border-[#CBD5E1]',
    destructive: disabled
      ? 'bg-[#E9EDF3] text-[#667085] border border-[#E9EDF3]'
      : 'bg-white text-[#B42318] border border-[#B42318] hover:bg-[#FFF0ED]',
    ghost: disabled
      ? 'text-[#667085]'
      : 'text-[#014BAA] hover:bg-[#EDF4FF]',
  };

  return (
    <button
      disabled={disabled}
      className={cn(base, sizing, variants[variant], className)}
      {...props}
    >
      {children}
    </button>
  );
}

export function Panel({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-[10px] border border-[#E2E7EF] bg-white shadow-[0_1px_2px_rgba(11,15,25,0.04)]',
        className,
      )}
    >
      {children}
    </div>
  );
}
