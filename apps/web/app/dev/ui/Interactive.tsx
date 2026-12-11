'use client';

import { Button, Dialog, DialogClose, Menu, Tabs, Tooltip, useToast } from '@1press/ui';
import s from './page.module.css';

export function Interactive() {
  const toast = useToast();
  return (
    <div className={s.stack}>
      <div className={s.row}>
        <Dialog
          title="Save to a collection"
          description="Pick where this screen goes."
          trigger={<Button>Open dialog</Button>}
        >
          <div className={s.row}>
            <DialogClose asChild>
              <Button variant="primary">Save</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
          </div>
        </Dialog>
        <Tooltip content="Copies a prompt tuned for Claude Code">
          <Button>Hover for tooltip</Button>
        </Tooltip>
        <Menu
          trigger={<Button>Open menu</Button>}
          items={[
            { label: 'Copy link' },
            { label: 'Add to collection' },
            { label: 'Report', danger: true },
          ]}
        />
        <Button
          onClick={() =>
            toast({
              title: 'Prompt copied',
              description: 'Paste it into Claude Code.',
              tone: 'success',
            })
          }
        >
          Show toast
        </Button>
      </div>
      <Tabs
        label="Prompt variants"
        tabs={[
          {
            value: 'claude',
            label: 'Claude Code',
            content: <p className={s.muted}>Prompt for Claude Code.</p>,
          },
          {
            value: 'cursor',
            label: 'Cursor',
            content: <p className={s.muted}>Prompt for Cursor.</p>,
          },
          { value: 'v0', label: 'v0', content: <p className={s.muted}>Prompt for v0.</p> },
        ]}
      />
    </div>
  );
}
