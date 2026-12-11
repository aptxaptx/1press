'use client';
/** The progress view on /r/[id] for a press that is still running. */
import { useState } from 'react';
import type { PressStatus } from '@1press/taste/press/types';
import { PressProgress } from './PressProgress';
import { Roller } from './Roller';
import styles from './ProgressStage.module.css';

export function ProgressStage(props: { id: string; status: PressStatus; retryHref: string }) {
  const [status, setStatus] = useState(props.status);
  const working = status !== 'failed' && status !== 'done';
  return (
    <div className={styles.stage}>
      <div className={styles.art}>
        <Roller
          working={working}
          label={working ? 'The press roller reprinting your page' : undefined}
        />
      </div>
      <PressProgress
        id={props.id}
        initialStatus={props.status}
        retryHref={props.retryHref}
        onStatus={setStatus}
      />
    </div>
  );
}
