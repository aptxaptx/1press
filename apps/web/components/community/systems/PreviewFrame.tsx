'use client';

import { useState } from 'react';
import type { PreviewVars } from '@1press/community/preview';
import { SystemPreview } from './SystemPreview';
import { ModeToggle } from './ModeToggle';
import s from './frame.module.css';

/** Live preview with a light and dark toggle. Both var sets come from the server. */
export function PreviewFrame({
  name,
  light,
  dark,
}: {
  name: string;
  light: PreviewVars;
  dark: PreviewVars;
}) {
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  return (
    <div className={s.frame}>
      <div className={s.bar}>
        <p className={s.caption}>Live preview with this system&rsquo;s tokens</p>
        <ModeToggle mode={mode} onChange={setMode} />
      </div>
      <SystemPreview name={name} vars={mode === 'light' ? light : dark} mode={mode} />
    </div>
  );
}
