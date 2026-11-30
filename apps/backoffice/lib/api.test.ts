import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiPage } from './api';

afterEach(() => vi.unstubAllGlobals());

const reply = (body: unknown, headers: Record<string, string> = {}, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status, headers })));

describe('AC-S14A-12 apiPage reads the total from X-Total-Count', () => {
  it('returns the body and the number from the header', async () => {
    reply([{ id: 'a' }], { 'X-Total-Count': '130' });
    const page = await apiPage<{ id: string }[]>('/applications?limit=25&offset=0');
    expect(page).toEqual({ body: [{ id: 'a' }], total: 130 });
    expect(fetch).toHaveBeenCalledWith('/api/bff/applications?limit=25&offset=0', expect.anything());
  });

  it('has no total when the header is missing or not a number', async () => {
    reply([{ id: 'a' }]);
    expect((await apiPage('/applications')).total).toBeNull();
    reply([], { 'X-Total-Count': 'abc' });
    expect((await apiPage('/applications')).total).toBeNull();
  });

  it('turns an error reply into an ApiError with the problem detail', async () => {
    reply({ detail: 'limit must not be greater than 100' }, {}, 422);
    await expect(apiPage('/applications?limit=500')).rejects.toMatchObject({ status: 422, message: 'limit must not be greater than 100' });
    await expect(apiPage('/applications?limit=500')).rejects.toBeInstanceOf(ApiError);
  });
});
