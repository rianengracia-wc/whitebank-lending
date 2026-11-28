'use client';
import * as React from 'react';
import { errorMessage } from './api';

/** Loads once on mount (and on reload); `load` must be stable (declare it outside the component or memoize it). */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    load().then(
      (d) => live && (setData(d), setError(null)),
      (e) => live && setError(errorMessage(e)),
    );
    return () => {
      live = false;
    };
  }, [load, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}
