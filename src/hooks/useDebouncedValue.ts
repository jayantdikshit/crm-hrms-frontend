"use client";

import * as React from "react";

export const ORG_SEARCH_DEBOUNCE_MS = 350;

export function normalizeSearchTerm(value: string): string {
  return value.trim();
}

export interface DebouncedScheduler<T> {
  schedule: (nextValue: T) => void;
  flushNow: (nextValue: T) => void;
  cancel: () => void;
  getCommittedValue: () => T;
}

/**
 * Pure debounce controller used by `useDebouncedValue` and unit tests.
 * Coalesces rapid changes and only invokes `onCommit` when the normalized value changes.
 */
export function createDebouncedScheduler<T>(
  initialValue: T,
  delayMs: number,
  options: {
    normalize?: (value: T) => T;
    onCommit: (settledValue: T, previousValue: T) => void;
    setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
    clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
  },
): DebouncedScheduler<T> {
  const normalize = options.normalize ?? ((val: T) => val);
  const setTimer = options.setTimer ?? globalThis.setTimeout;
  const clearTimer = options.clearTimer ?? globalThis.clearTimeout;

  let committed = normalize(initialValue);
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
  };

  const commitIfChanged = (candidate: T) => {
    const normalized = normalize(candidate);
    if (Object.is(normalized, committed)) {
      return;
    }
    const prev = committed;
    committed = normalized;
    options.onCommit(normalized, prev);
  };

  return {
    schedule: (nextValue: T) => {
      cancel();
      const normalized = normalize(nextValue);
      if (Object.is(normalized, committed)) {
        return;
      }
      timerId = setTimer(() => {
        timerId = null;
        commitIfChanged(normalized);
      }, delayMs);
    },
    flushNow: (nextValue: T) => {
      cancel();
      commitIfChanged(nextValue);
    },
    cancel,
    getCommittedValue: () => committed,
  };
}

export interface UseDebouncedValueOptions<T> {
  normalize?: (value: T) => T;
  onSettledChange?: (settledValue: T) => void;
}

function identityNormalize<T>(val: T): T {
  return val;
}

/**
 * React hook maintaining a responsive input value separately from its settled debounced value.
 * Calls `onSettledChange` in the same React commit when the settled value changes so pagination
 * resets cleanly without firing intermediate requests.
 */
export function useDebouncedValue<T>(
  value: T,
  delayMs = ORG_SEARCH_DEBOUNCE_MS,
  options?: UseDebouncedValueOptions<T>,
): readonly [T, (nextValue: T) => void] {
  const normalize = options?.normalize ?? identityNormalize;
  const normalizeRef = React.useRef(normalize);
  const [debouncedValue, setDebouncedValue] = React.useState<T>(() =>
    normalize(value),
  );
  const committedRef = React.useRef<T>(debouncedValue);
  const onSettledChangeRef = React.useRef(options?.onSettledChange);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    normalizeRef.current = normalize;
  }, [normalize]);

  React.useEffect(() => {
    onSettledChangeRef.current = options?.onSettledChange;
  }, [options?.onSettledChange]);

  const cancelPending = React.useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    const normalized = normalizeRef.current(value);
    cancelPending();

    if (Object.is(normalized, committedRef.current)) {
      return;
    }

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (Object.is(normalized, committedRef.current)) {
        return;
      }
      committedRef.current = normalized;
      setDebouncedValue(normalized);
      onSettledChangeRef.current?.(normalized);
    }, delayMs);

    return cancelPending;
  }, [value, delayMs, cancelPending]);

  const setImmediateValue = React.useCallback(
    (nextValue: T) => {
      cancelPending();
      const normalized = normalizeRef.current(nextValue);
      if (Object.is(normalized, committedRef.current)) {
        return;
      }
      committedRef.current = normalized;
      setDebouncedValue(normalized);
      onSettledChangeRef.current?.(normalized);
    },
    [cancelPending],
  );

  return [debouncedValue, setImmediateValue] as const;
}
