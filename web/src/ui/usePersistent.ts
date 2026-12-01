import { useState } from 'react';

/** useState that remembers its value on this device (section open/closed and similar). */
export function usePersistent<T>(key: string, initial: T): [T, (v: T) => void] {
  const k = `daybook.ui.${key}`;
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(k);
      return s == null ? initial : (JSON.parse(s) as T);
    } catch {
      return initial;
    }
  });
  return [
    v,
    (next: T) => {
      setV(next);
      try {
        localStorage.setItem(k, JSON.stringify(next));
      } catch {
        /* private mode: still works for this session */
      }
    },
  ];
}
