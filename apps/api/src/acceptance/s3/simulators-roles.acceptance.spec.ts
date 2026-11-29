/**
 * S3 acceptance: simulator switches are for the demo operator only.
 * Covers: AC-S3-24 (Should: demo operator sets and reads; the five other roles get 403 and nothing changes;
 *         no token is 401). The demo-mode-off refusal needs a differently configured app and is not covered here.
 */
import { PROBLEM, S3Ctx, S3User, boot3, call, itDb, shutdown } from './s3-support';
import { resetSwitches } from '../../test-utils';

describe('S3 acceptance: /dev/simulators roles', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  beforeEach(async () => {
    if (ctx) await resetSwitches(ctx.app);
  });
  afterAll(() => shutdown(ctx));

  const state = async () => {
    const res = await call(ctx, 'get', '/dev/simulators', ctx.tokens.demo);
    expect(res.status).toBe(200);
    return res.body;
  };

  itDb('AC-S3-24 the demo operator reads the switches and sets the bureau to outage (200), and the state shows it', async () => {
    const read = await call(ctx, 'get', '/dev/simulators', ctx.tokens.demo);
    expect(read.status).toBe(200);
    const res = await call(ctx, 'put', '/dev/simulators/bureau', ctx.tokens.demo, { mode: 'outage' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(await state())).toContain('outage');
    expect(JSON.stringify(await state())).not.toEqual(JSON.stringify(read.body));
  });

  const OTHERS: S3User[] = ['paolo', 'rina', 'marco', 'ella', 'diane'];
  for (const user of OTHERS) {
    itDb(`AC-S3-24 ${user} cannot read the switches: 403`, async () => {
      const res = await call(ctx, 'get', '/dev/simulators', ctx.tokens[user]);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    });
    itDb(`AC-S3-24 ${user} cannot change a switch: 403 and the state is unchanged`, async () => {
      const before = JSON.stringify(await state());
      const res = await call(ctx, 'put', '/dev/simulators/bureau', ctx.tokens[user], { mode: 'outage' });
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(JSON.stringify(await state())).toBe(before);
    });
  }

  itDb('AC-S3-24 without a token both routes are 401 and the state is unchanged', async () => {
    const before = JSON.stringify(await state());
    expect((await call(ctx, 'get', '/dev/simulators')).status).toBe(401);
    expect((await call(ctx, 'put', '/dev/simulators/bureau', undefined, { mode: 'outage' })).status).toBe(401);
    expect(JSON.stringify(await state())).toBe(before);
  });
});
