import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pagination } from './pagination';

function setup(props: Partial<React.ComponentProps<typeof Pagination>> = {}) {
  const onPageChange = vi.fn();
  const onSizeChange = vi.fn();
  render(<Pagination label="Applications pages" total={130} page={2} size={25} onPageChange={onPageChange} onSizeChange={onSizeChange} {...props} />);
  return { onPageChange, onSizeChange };
}

describe('Pagination states (AC-S14A-13)', () => {
  it('shows the count, Previous, Next, the page position and Rows per page', () => {
    setup();
    expect(screen.getByText('Showing 26 to 50 of 130')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    expect(screen.getByText('Page 2 of 6')).toBeInTheDocument();
    const select = screen.getByLabelText('Rows per page');
    expect(select).toHaveValue('25');
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['10', '25', '50', '100']);
  });

  it('disables Previous on page 1', () => {
    setup({ page: 1 });
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    expect(screen.getByText('Showing 1 to 25 of 130')).toBeInTheDocument();
  });

  it('disables Next on the last page and words the short last page', () => {
    setup({ page: 6 });
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
    expect(screen.getByText('Showing 126 to 130 of 130')).toBeInTheDocument();
    expect(screen.getByText('Page 6 of 6')).toBeInTheDocument();
  });

  it('shows only the count line when everything fits on one page', () => {
    setup({ total: 7, page: 1 });
    expect(screen.getByText('Showing 1 to 7 of 7')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByLabelText('Rows per page')).toBeNull();
  });

  it('shows only the count line for exactly one full page and for a single row', () => {
    setup({ total: 25, page: 1 });
    expect(screen.getByText('Showing 1 to 25 of 25')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('AC-S14A-13 keeps the rows-per-page select when a larger size makes one page, so the choice can be undone', async () => {
    const { onSizeChange } = setup({ total: 60, page: 1, size: 100 });
    expect(screen.queryByRole('button')).toBeNull();
    await userEvent.setup().selectOptions(screen.getByLabelText('Rows per page'), '25');
    expect(onSizeChange).toHaveBeenCalledWith(25);
  });

  it('shows a single row as "Showing 1 to 1 of 1"', () => {
    setup({ total: 1, page: 1 });
    expect(screen.getByText('Showing 1 to 1 of 1')).toBeInTheDocument();
  });

  it('renders nothing for no rows', () => {
    setup({ total: 0, page: 1 });
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(document.querySelector('[aria-live]')).toBeNull();
  });

  it('offers the sizes it is given', () => {
    setup({ sizes: [5, 25], size: 5, total: 40, page: 1 });
    expect(within(screen.getByLabelText('Rows per page')).getAllByRole('option').map((o) => o.textContent)).toEqual(['5', '25']);
  });
});

describe('Pagination is labelled and operable (AC-S14A-14)', () => {
  it('is a nav landmark named for the list', () => {
    setup();
    expect(screen.getByRole('navigation', { name: 'Applications pages' })).toBeInTheDocument();
  });

  it('announces the count and the page in a polite live region', () => {
    setup();
    // Not role="status": a screen can have its own status line, and a second one would make role queries ambiguous.
    const status = document.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(screen.queryByRole('status')).toBeNull();
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('Showing 26 to 50 of 130');
    expect(status).toHaveTextContent('page 2 of 6');
  });

  it('every control is at least 44 px tall', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Previous page' })).toHaveClass('h-11');
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveClass('h-11');
    expect(screen.getByLabelText('Rows per page')).toHaveClass('h-11');
  });

  it('Previous and Next report the new page when pressed', async () => {
    const user = userEvent.setup();
    const { onPageChange } = setup();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(1);
  });

  it('works from the keyboard: Tab reaches the buttons and the select, Enter and Space press', async () => {
    const user = userEvent.setup();
    const { onPageChange } = setup();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Previous page' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    await user.keyboard(' ');
    expect(onPageChange).toHaveBeenCalledTimes(2);
    await user.tab();
    expect(screen.getByLabelText('Rows per page')).toHaveFocus();
  });

  it('does not call back from a disabled button', async () => {
    const user = userEvent.setup();
    const { onPageChange } = setup({ page: 1 });
    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it('reports the chosen size as a number', async () => {
    const user = userEvent.setup();
    const { onSizeChange } = setup();
    await user.selectOptions(screen.getByLabelText('Rows per page'), '50');
    expect(onSizeChange).toHaveBeenCalledWith(50);
  });

  it('keeps focus on the pressed button, and hands it to Previous when Next becomes disabled', async () => {
    function Harness() {
      const [page, setPage] = useState(1);
      return <Pagination label="Pages" total={60} page={page} size={25} onPageChange={setPage} onSizeChange={() => undefined} />;
    }
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous page' })).toHaveFocus();
  });
});
