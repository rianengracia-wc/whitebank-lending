'use client';
import * as React from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Button } from './button';

export interface ConfirmDialogProps {
  /** The button that opens the dialog; omit it to open the dialog from your own state with `open`. */
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  /** The label of the button that closes the dialog without acting; Cancel unless it would clash with the action name. */
  cancelLabel?: string;
  onConfirm: () => void;
  /** Facts the person is about to act on, shown between the description and the buttons. */
  children?: React.ReactNode;
  /** True while the action runs: the confirm button is disabled so it cannot fire twice. */
  pending?: boolean;
  /** Id of text that says why the confirm button is disabled, read out with the button. */
  confirmDescribedBy?: string;
  /** Id of an element inside the dialog to focus on open instead of Cancel (for example the field the person must fill in). */
  initialFocusId?: string;
}

/** Asks before a consequential action. Cancel (or Escape) closes it and runs nothing. */
export function ConfirmDialog({
  trigger,
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  children,
  pending,
  confirmDescribedBy,
  initialFocusId,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-foreground/40" />
        <AlertDialog.Content
          onOpenAutoFocus={
            initialFocusId
              ? (e) => {
                  const el = document.getElementById(initialFocusId);
                  if (el) {
                    e.preventDefault();
                    el.focus();
                  }
                }
              : undefined
          }
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-surface p-5 shadow-lg">
          <AlertDialog.Title className="text-base font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-foreground/80">
            {description}
          </AlertDialog.Description>
          {children}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="outline">{cancelLabel}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button onClick={onConfirm} disabled={pending} aria-describedby={confirmDescribedBy}>{confirmLabel}</Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
