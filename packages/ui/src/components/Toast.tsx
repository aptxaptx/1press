'use client';

import * as T from '@radix-ui/react-toast';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import s from './Toast.module.css';

type Toast = {
  id: number;
  title: string;
  description?: string;
  tone?: 'neutral' | 'success' | 'danger';
};
const Ctx = createContext<(t: Omit<Toast, 'id'>) => void>(() => {});

export function useToast() {
  return useContext(Ctx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    setToasts((all) => [...all.slice(-2), { ...t, id: Date.now() + Math.random() }]);
  }, []);
  return (
    <Ctx.Provider value={push}>
      <T.Provider swipeDirection="right" duration={4000}>
        {children}
        {toasts.map((t) => (
          <T.Root
            key={t.id}
            className={[s.toast, t.tone && s[t.tone]].filter(Boolean).join(' ')}
            onOpenChange={(open) => {
              if (!open) setToasts((all) => all.filter((x) => x.id !== t.id));
            }}
          >
            <T.Title className={s.title}>{t.title}</T.Title>
            {t.description ? (
              <T.Description className={s.description}>{t.description}</T.Description>
            ) : null}
          </T.Root>
        ))}
        <T.Viewport className={s.viewport} label="Notifications ({hotkey})" />
      </T.Provider>
    </Ctx.Provider>
  );
}
