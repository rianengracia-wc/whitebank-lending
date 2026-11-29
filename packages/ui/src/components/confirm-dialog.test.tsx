import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConfirmDialog } from './confirm-dialog';

describe('ConfirmDialog initial focus', () => {
  const dialog = (initialFocusId?: string) => (
    <ConfirmDialog open title="Revoke?" description="Why" confirmLabel="Revoke" onConfirm={() => undefined} initialFocusId={initialFocusId}>
      <textarea id="reason" aria-label="Reason" />
    </ConfirmDialog>
  );

  it('focuses the element named by initialFocusId when the dialog opens (AC-S10B-23)', async () => {
    render(dialog('reason'));
    await screen.findByRole('alertdialog');
    expect(screen.getByLabelText('Reason')).toHaveFocus();
  });

  it('keeps the default (Cancel) when no initialFocusId is given, and when the id is not in the dialog', async () => {
    const first = render(dialog());
    await screen.findByRole('alertdialog');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    first.unmount();
    render(dialog('missing'));
    await screen.findByRole('alertdialog');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });
});
