import { Body, Controller, Get, INestApplication, Module, NotFoundException, Post } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { DEMO_PASSWORD, SEED_USERS, createDataSource, testing } from '@whitebank/base';
import { CreateApplicationRequest, Public, ROLES, Roles, requestLogger } from '@whitebank/core';
import request from 'supertest';
import { AppModule } from '../app.module';
import { TEST_JWT_SECRET } from '../test-utils';

/**
 * Test-only controller, defined here and never registered in AppModule. It lives in apps/api because only this
 * package has @nestjs/testing, supertest and the express adapter.
 */
let changes = 0;

@Controller('test-only')
class ProbeController {
  @Get('unmarked') unmarked() {
    return { ok: true };
  }
  @Public() @Get('open') open() {
    return { ok: true };
  }
  @Roles('loan_officer') @Post('officer-action') officerAction() {
    changes++;
    return { changed: true };
  }
  @Roles('loan_ops_supervisor') @Post('supervisor-action') supervisorAction() {
    changes++;
    return { changed: true };
  }
  @Roles(...ROLES) @Get('things/:id') thing() {
    return { ok: true };
  }
  @Roles(...ROLES) @Get('missing') missing() {
    throw new NotFoundException('That application does not exist.');
  }
  @Roles(...ROLES) @Get('conflict') conflict() {
    throw Object.assign(new Error('duplicate key value violates unique constraint "uq_x"'), { driverError: { code: '23505' } });
  }
  @Roles(...ROLES) @Get('boom') boom() {
    throw new Error('select * from users where nric = S1234567D failed at postgres://wb:topsecretpw@10.0.0.5:5432/db');
  }
  @Roles(...ROLES) @Post('validate') validate(@Body() body: CreateApplicationRequest) {
    return body;
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

const PROBLEM = /application\/problem\+json/;
const maybeUrl = process.env.DATABASE_URL;
const itDb = testing.itWithDb;

describe('security and errors (the app module registers AuthModule)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const logged: string[] = [];
  let stdout: jest.SpyInstance;
  let stderr: jest.SpyInstance;

  const login = async (username: string, password = DEMO_PASSWORD) => request(app.getHttpServer()).post('/auth/login').send({ username, password });
  const tokenFor = async (username: string) => (await login(username)).body.token as string;

  beforeAll(async () => {
    if (!maybeUrl) return;
    const ds = createDataSource(maybeUrl);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    await ds.destroy();
    stdout = jest.spyOn(process.stdout, 'write').mockImplementation((chunk: unknown) => {
      logged.push(String(chunk));
      return true;
    });
    stderr = jest.spyOn(process.stderr, 'write').mockImplementation((chunk: unknown) => {
      logged.push(String(chunk));
      return true;
    });
    const moduleRef = await Test.createTestingModule({
      imports: [
        AppModule.register({ databaseUrl: maybeUrl, jwtSecret: TEST_JWT_SECRET }),
        ProbeModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(requestLogger((l) => logged.push(l)));
    await app.init();
    http = request(app.getHttpServer());
    for (let i = 0; i < 50 && (await http.get('/health')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
  });
  afterAll(async () => {
    stdout?.mockRestore();
    stderr?.mockRestore();
    await app?.close();
  });
  beforeEach(() => {
    changes = 0;
    logged.length = 0;
  });

  // ---- AC-F1-01 -------------------------------------------------------------------------------------------------
  describe.each(SEED_USERS)('AC-F1-01 sign-in as $username', (u) => {
    itDb(`AC-F1-01 ${u.role} signs in and /auth/me returns the same user and role`, async () => {
      const res = await login(u.username);
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ id: u.id, username: u.username, fullName: u.fullName, role: u.role });
      const me = await request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${res.body.token}`);
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ id: u.id, role: u.role });
    });
  });

  itDb('AC-F1-01 the token is HS256, expires in 8 hours and carries id, username and role only', async () => {
    const { token } = (await login('paolo')).body;
    const [h, p] = token.split('.').slice(0, 2).map((s: string) => JSON.parse(Buffer.from(s, 'base64url').toString()));
    expect(h.alg).toBe('HS256');
    expect(p.exp - p.iat).toBe(8 * 3600);
    expect(Object.keys(p).sort()).toEqual(['exp', 'iat', 'role', 'sub', 'username']);
  });

  itDb('AC-F1-01 a wrong password and an unknown user get the same 401 with no token', async () => {
    const wrong = await login('paolo', 'not-the-password');
    const unknown = await login('nobody');
    for (const r of [wrong, unknown]) {
      expect(r.status).toBe(401);
      expect(r.headers['content-type']).toMatch(PROBLEM);
      expect(r.body.token).toBeUndefined();
    }
    expect(wrong.body.detail).toBe(unknown.body.detail);
    expect(wrong.body.detail).not.toMatch(/unknown|no such|not found|does not exist|wrong password|incorrect password/i);
  });

  itDb('AC-F1-01 sign-in with a missing field is a 422 naming the field', async () => {
    const res = await request(app.getHttpServer()).post('/auth/login').send({ username: 'paolo' });
    expect(res.status).toBe(422);
    expect(res.body.errors.map((e: { field: string }) => e.field)).toContain('password');
  });

  // ---- AC-F1-31 -------------------------------------------------------------------------------------------------
  itDb('AC-F1-31 no password, hash or token appears in any response body or log line', async () => {
    const res = await login('paolo');
    const token: string = res.body.token;
    const me = await request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${token}`);
    await login('paolo', 'WrongPassw0rd!');
    const bodies = JSON.stringify([res.body, me.body]);
    expect(bodies).not.toMatch(/password|\$2[aby]\$/i);
    expect(bodies.replace(token, '')).not.toContain(token);
    const log = logged.join('\n');
    expect(log).not.toContain(token);
    expect(log).not.toContain(DEMO_PASSWORD);
    expect(log).not.toContain('WrongPassw0rd!');
    expect(log).not.toMatch(/\$2[aby]\$/);
  });

  // ---- AC-F1-02 -------------------------------------------------------------------------------------------------
  itDb('AC-F1-02 a missing token is refused with 401 and nothing changes', async () => {
    const res = await request(app.getHttpServer()).post('/test-only/officer-action');
    expect(res.status).toBe(401);
    expect(changes).toBe(0);
  });

  itDb('AC-F1-02 malformed, tampered, forged and expired tokens are refused with 401', async () => {
    const good = await tokenFor('paolo');
    const [h, p, s] = good.split('.');
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    const altered = [h, Buffer.from(JSON.stringify({ ...payload, role: 'loan_ops_supervisor' })).toString('base64url'), s].join('.');
    const jwt = app.get(JwtService, { strict: false });
    const expired = await jwt.signAsync({ sub: payload.sub, username: 'paolo', role: 'loan_officer' }, { expiresIn: -10 });
    const forged = await new JwtService({ secret: 'some-other-secret-value' }).signAsync({ sub: payload.sub, username: 'paolo', role: 'loan_officer' });
    for (const bad of ['garbage', 'a.b.c', altered, expired, forged]) {
      const res = await request(app.getHttpServer()).post('/test-only/officer-action').set('Authorization', `Bearer ${bad}`);
      expect(res.status).toBe(401);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    }
    const wrongScheme = await request(app.getHttpServer()).get('/auth/me').set('Authorization', `Basic ${good}`);
    expect(wrongScheme.status).toBe(401);
    expect(changes).toBe(0);
  });

  itDb('AC-F1-02 only sign-in and the health probe are open', async () => {
    const health = await request(app.getHttpServer()).get('/health');
    expect([401, 403]).not.toContain(health.status);
    const signIn = await request(app.getHttpServer()).post('/auth/login').send({ username: 'paolo', password: DEMO_PASSWORD });
    expect([401, 403]).not.toContain(signIn.status);
    expect((await request(app.getHttpServer()).get('/auth/me')).status).toBe(401);
    expect((await request(app.getHttpServer()).post('/health')).status).not.toBe(200); // only GET /health is open
  });

  itDb('AC-F1-02 a route added without being marked open is closed; @Public() opens it', async () => {
    expect((await request(app.getHttpServer()).get('/test-only/unmarked')).status).toBe(401);
    expect((await request(app.getHttpServer()).get('/test-only/open')).status).toBe(200);
  });

  itDb('AC-F1-02 a signed-in user on a route with no role permissions is refused with 403', async () => {
    const res = await request(app.getHttpServer()).get('/test-only/unmarked').set('Authorization', `Bearer ${await tokenFor('paolo')}`);
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toMatch(PROBLEM);
  });

  itDb('AC-F1-02 sign-in with malformed JSON is a 400 problem, and a 73-character password is a 422', async () => {
    const bad = await request(app.getHttpServer()).post('/auth/login').set('Content-Type', 'application/json').send('{"username":');
    expect(bad.status).toBe(400);
    expect(bad.headers['content-type']).toMatch(PROBLEM);
    const long = await request(app.getHttpServer()).post('/auth/login').send({ username: 'paolo', password: 'x'.repeat(73) });
    expect(long.status).toBe(422);
  });

  // ---- AC-F1-03 (guard part) ------------------------------------------------------------------------------------
  itDb('AC-F1-03 the wrong role gets 403 and nothing changes; the right role passes', async () => {
    const marco = await tokenFor('marco');
    const paolo = await tokenFor('paolo');
    const ella = await tokenFor('ella');
    const wrong = await request(app.getHttpServer()).post('/test-only/supervisor-action').set('Authorization', `Bearer ${paolo}`);
    expect(wrong.status).toBe(403);
    expect(wrong.headers['content-type']).toMatch(PROBLEM);
    expect((await request(app.getHttpServer()).post('/test-only/officer-action').set('Authorization', `Bearer ${marco}`)).status).toBe(403);
    expect(changes).toBe(0);
    expect((await request(app.getHttpServer()).post('/test-only/supervisor-action').set('Authorization', `Bearer ${ella}`)).status).toBe(201);
    expect(changes).toBe(1);
  });

  // ---- api-errors (AC-F1-30) ------------------------------------------------------------------------------------
  const asPaolo = async (method: 'get' | 'post', path: string, body?: object) => {
    const t = await tokenFor('paolo');
    const r = request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${t}`).set('X-Request-Id', 'rid-30');
    return body ? r.send(body) : r;
  };

  const expectProblem = (res: request.Response, status: number) => {
    expect(res.status).toBe(status);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body).toMatchObject({ type: 'about:blank', status });
    for (const k of ['title', 'detail', 'instance', 'requestId']) expect(typeof res.body[k]).toBe('string');
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  };

  itDb('AC-F1-30 an error has the standard body, with the request id of that response', async () => {
    const res = await asPaolo('get', '/test-only/missing');
    expectProblem(res, 404);
    expect(res.body.requestId).toBe('rid-30');
    expect(res.body.instance).toBe('/test-only/missing');
    expect(res.body.detail).toBe('That application does not exist.');
  });

  itDb('AC-F1-30 field-level 422 errors name each offending field', async () => {
    const res = await asPaolo('post', '/test-only/validate', { applicantId: 'not-a-uuid', productId: '1a000000-0000-4000-8000-000000000001', amount: 150000, tenorMonths: 24 });
    expectProblem(res, 422);
    const fields = res.body.errors.map((e: { field: string }) => e.field).sort();
    expect(fields).toEqual(['amount', 'applicantId', 'consents']);
    for (const e of res.body.errors) expect(e.message.length).toBeGreaterThan(3);
  });

  itDb('AC-F1-30 unauthorized and forbidden use the problem format', async () => {
    expectProblem(await request(app.getHttpServer()).get('/auth/me'), 401);
    const marco = await tokenFor('marco');
    const res = await request(app.getHttpServer()).post('/test-only/officer-action').set('Authorization', `Bearer ${marco}`);
    expectProblem(res, 403);
  });

  itDb('AC-F1-30 not found (known and unknown routes) and conflict use the problem format', async () => {
    expectProblem(await asPaolo('get', '/no/such/route'), 404);
    expectProblem(await request(app.getHttpServer()).get('/no/such/route'), 404);
    const conflict = await asPaolo('get', '/test-only/conflict');
    expectProblem(conflict, 409);
    expect(conflict.text).not.toMatch(/uq_x|duplicate key/);
  });

  itDb('AC-F1-30 an unexpected failure is a generic 500 with no stack, SQL, connection string or personal data', async () => {
    const res = await asPaolo('get', '/test-only/boom');
    expectProblem(res, 500);
    expect(res.text).not.toMatch(/select|postgres:|topsecretpw|S1234567D|10\.0\.0\.5|\bat .*\(|stack/i);
    const log = logged.join('\n');
    expect(log).toContain('select * from users'); // the real error is logged server side...
    expect(log).not.toMatch(/topsecretpw|postgres:\/\//); // ...without the connection string
  });

  // ---- platform-health, modified log scenarios ------------------------------------------------------------------
  itDb('AC-F1-31 log line has the route pattern, and the id, query string and secrets stay out', async () => {
    const t = await tokenFor('paolo');
    logged.length = 0;
    await request(app.getHttpServer())
      .get('/test-only/things/123?nric=S1234567D')
      .set('Authorization', `Bearer ${t}`);
    await request(app.getHttpServer()).post('/test-only/validate').set('Authorization', `Bearer ${t}`).send({ amount: 'SECRETBODY' });
    await request(app.getHttpServer()).get('/no/such/route');
    const lines = logged.filter((l) => l.startsWith('{') && l.includes('"route"')).map((l) => JSON.parse(l));
    expect(lines.map((l) => l.route)).toEqual(['/test-only/things/:id', '/test-only/validate', 'unmatched']);
    // The route field only: the requestId is a random UUID and can contain "123" by chance.
    expect(lines.map((l) => l.route).join('')).not.toMatch(/123|no\/such/);
    const all = logged.join('\n');
    expect(all).not.toMatch(/S1234567D|SECRETBODY/);
    expect(all).not.toContain(t);
  });
});
