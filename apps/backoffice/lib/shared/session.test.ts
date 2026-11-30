import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserDto } from '@whitebank/core/shared';

let user: UserDto | null = null;
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock('../server', async () => ({
  ...(await vi.importActual<object>('../server')),
  fetchCurrentUser: async () => user,
}));

const { requireAction } = await import('./session');
const as = (role: UserDto['role']): UserDto => ({ id: '1', username: 'u', fullName: 'U', role });

describe('requireAction', () => {
  beforeEach(() => {
    user = null;
  });

  it('sends a signed-out visitor to sign-in', async () => {
    await expect(requireAction('view_approval_queue')).rejects.toThrow('redirect:/login');
  });

  it('lets a role with the action in', async () => {
    user = as('approver');
    await expect(requireAction('view_approval_queue')).resolves.toMatchObject({ role: 'approver' });
  });

  it('sends a role without the action to its own home, not to an error', async () => {
    user = as('loan_ops');
    await expect(requireAction('view_approval_queue')).rejects.toThrow('redirect:/booking');
    user = as('collections');
    await expect(requireAction('manage_rulesets')).rejects.toThrow('redirect:/collections');
  });

  it('lets a role in when any one of several actions fits', async () => {
    user = as('approver');
    await expect(requireAction('view_all_applications', 'view_recommended_applications')).resolves.toBeDefined();
  });
});
