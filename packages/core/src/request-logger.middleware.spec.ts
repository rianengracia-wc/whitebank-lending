import { createServer, request, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { requestLogger } from './request-logger.middleware';

describe('requestLogger', () => {
  let server: Server;
  let port: number;
  const lines: string[] = [];

  beforeAll(async () => {
    const mw = requestLogger((l) => lines.push(l));
    server = createServer((req, res) => mw(req, res, () => res.end('ok')));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise((r) => server.close(r)));
  beforeEach(() => {
    lines.length = 0;
  });

  const call = (path: string, headers: Record<string, string> = {}, body?: string) =>
    new Promise<{ id: string }>((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, path, headers, method: body ? 'POST' : 'GET' }, (res) => {
        res.resume();
        res.on('end', () => resolve({ id: String(res.headers['x-request-id']) }));
      });
      req.on('error', reject);
      req.end(body);
    });

  const UUID = /^[0-9a-f-]{36}$/;

  it('H6 generates an id when none is sent', async () => {
    expect((await call('/x')).id).toMatch(UUID);
  });

  it('H7 propagates a well-formed id', async () => {
    expect((await call('/x', { 'X-Request-Id': 'abc.DEF_1-2' })).id).toBe('abc.DEF_1-2');
  });

  it('H8 replaces a malformed id (too long, bad characters, empty)', async () => {
    expect((await call('/x', { 'X-Request-Id': 'a'.repeat(129) })).id).toMatch(UUID);
    expect((await call('/x', { 'X-Request-Id': 'bad id!' })).id).toMatch(UUID);
    expect((await call('/x', { 'X-Request-Id': '' })).id).toMatch(UUID);
  });

  it('H9 writes one JSON line with id, method, path (no query), status, duration', async () => {
    await call('/health?token=secret', { 'X-Request-Id': 'rid-1' });
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]);
    expect(Object.keys(entry).sort()).toEqual(['durationMs', 'method', 'path', 'requestId', 'status']);
    expect(entry).toMatchObject({ requestId: 'rid-1', method: 'GET', path: '/health', status: 200 });
    expect(typeof entry.durationMs).toBe('number');
  });

  it('H10 never logs the Authorization header or the body', async () => {
    await call('/x', { Authorization: 'Bearer SUPERSECRET' }, '{"nric":"S1234567D"}');
    const out = lines.join('\n');
    expect(out).not.toContain('SUPERSECRET');
    expect(out).not.toContain('S1234567D');
  });
});
