'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import s from './Toast.module.css';

type Toast = {
  id: number;
  title: string;
  description?: string;
  tone?: 'neutral' | 'success' | 'danger';
};
const Ctx = createContext<(t: Omit<Toast, 'id'>) => void>(() => {});
const DURATION = 4000;

export function useToast() {
  return useContext(Ctx);
}

/**
 * Toasts in a polite live region, no dependencies: it sits in the root layout, so it stays out of
 * every page's JavaScript budget (section 31). Hovering or focusing a toast keeps it open.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    setToasts((all) => [...all.slice(-2), { ...t, id: Date.now() + Math.random() }]);
  }, []);
  const remove = useCallback(
    (id: number) => setToasts((all) => all.filter((x) => x.id !== id)),
    [],
  );
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className={s.viewport} role="region" aria-live="polite" aria-label="Notifications">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDone={remove} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function ToastItem({ toast, onDone }: { toast: Toast; onDone: (id: number) => void }) {
  const [held, setHeld] = useState(false);
  const left = useRef(DURATION);
  useEffect(() => {
    if (held) return;
    const start = Date.now();
    const id = setTimeout(() => onDone(toast.id), left.current);
    return () => {
      clearTimeout(id);
      left.current = Math.max(1000, left.current - (Date.now() - start));
    };
  }, [held, onDone, toast.id]);
  return (
    <div
      className={[s.toast, toast.tone && s[toast.tone]].filter(Boolean).join(' ')}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className={s.title}>{toast.title}</span>
      {toast.description ? <span className={s.description}>{toast.description}</span> : null}
    </div>
  );
}
