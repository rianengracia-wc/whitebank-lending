import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import NotFound from './not-found';

describe('not-found page', () => {
  it('B5: states the page was not found, links back to the root and shows no stack text', () => {
    render(<NotFound />);
    expect(screen.getByRole('heading', { name: /not found/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to the home page/i })).toHaveAttribute('href', '/');
    expect(document.body.textContent).not.toMatch(/\bat \S+ \(|stack|error:|\.tsx?:\d+/i);
  });
});
