import { useEffect, useRef } from 'react';
import type { ChangeEvent, FormEvent, RefObject } from 'react';

/** Return true when focus sits inside an interactive text/form control. */
export function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (el as HTMLElement).isContentEditable === true;
}

/**
 * Bind Ctrl/Cmd+K and `/` shortcuts to focus a search input without leaking a
 * literal `'/'` character into the input value across Chromium key/char phases.
 */
export function useSlashSearchShortcut(
  inputRef: RefObject<HTMLInputElement | null>,
  value: string,
  setValue: (next: string) => void,
  disabled = false,
) {
  const suppressSlashRef = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    let clearTimer: number | null = null;

    function onKeyDown(e: KeyboardEvent) {
      if (disabled) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (isEditableElement(document.activeElement)) return;
        e.preventDefault();
        e.stopPropagation();
        suppressSlashRef.current = true;
        if (clearTimer !== null) window.clearTimeout(clearTimer);
        clearTimer = window.setTimeout(() => {
          suppressSlashRef.current = false;
        }, 150);
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.key === '/' && suppressSlashRef.current) {
        suppressSlashRef.current = false;
        if (clearTimer !== null) {
          window.clearTimeout(clearTimer);
          clearTimer = null;
        }
      }
    }

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [inputRef, disabled]);

  function onBeforeInput(e: FormEvent<HTMLInputElement>) {
    const data = (e.nativeEvent as unknown as InputEvent | undefined)?.data;
    if (suppressSlashRef.current && data === '/') {
      e.preventDefault();
      suppressSlashRef.current = false;
    }
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const nextVal = e.currentTarget.value;
    const data = (e.nativeEvent as unknown as InputEvent | undefined)?.data;
    const prevVal = valueRef.current;
    if (
      suppressSlashRef.current &&
      (data === '/' || nextVal === `${prevVal}/` || nextVal === `/${prevVal}`)
    ) {
      suppressSlashRef.current = false;
      e.currentTarget.value = prevVal;
      return;
    }
    setValue(nextVal);
  }

  return { onBeforeInput, onChange };
}
