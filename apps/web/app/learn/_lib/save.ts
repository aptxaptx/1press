import { mergeProgress, type LocalProgress } from '@1press/tools/learn/client';
import { readProgress, writeProgress } from './progress';
import { syncProgress } from './sync';

/**
 * Push local progress to the account in the background. Signed-out visitors get
 * { ok: false, reason: 'signed-out' } and nothing happens; errors are ignored (local progress
 * stays the source of truth on this device). On success the merged account progress is folded
 * back into local progress, merged again in case the learner acted while the request ran.
 */
export function syncInBackground(progress: LocalProgress): void {
  syncProgress(progress)
    .then((result) => {
      if (result.ok) writeProgress(mergeProgress(readProgress(), result.progress));
    })
    .catch(() => {});
}
