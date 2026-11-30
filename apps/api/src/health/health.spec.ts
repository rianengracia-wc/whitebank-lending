import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DatabaseConnection } from '@whitebank/base';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { AppModule, configureApp } from '../app.module';
import { itWithDb, testAppOptions, UNREACHABLE_URL } from '../test-utils';

async function createApp(url: string): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(testAppOptions(url))] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

describe('GET /health', () => {
  let app: INestApplication | undefined;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true); // quiet request logs
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app?.close();
    app = undefined;
  });

  itWithDb('H1 returns 200 ok/up when the database is up', async () => {
    app = await createApp(process.env.DATABASE_URL as string);
    let res = await request(app.getHttpServer()).get('/health');
    for (let i = 0; i < 50 && res.status !== 200; i++) {
      await new Promise((r) => setTimeout(r, 100));
      res = await request(app.getHttpServer()).get('/health');
    }
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('H2 returns 503 when the database is unreachable and the API keeps answering', async () => {
    app = await createApp(UNREACHABLE_URL);
    const server = app.getHttpServer();
    const first = await request(server).get('/health');
    expect(first.status).toBe(503);
    expect(first.body).toEqual({ status: 'degraded', database: 'down' });
    expect((await request(server).get('/health')).status).toBe(503);
    expect((await request(server).get('/nope')).status).toBe(404);
  });

  it('H3 starts with the database down and reports it', async () => {
    await expect((async () => (app = await createApp(UNREACHABLE_URL)))()).resolves.toBeDefined();
    const res = await request(app!.getHttpServer()).get('/health');
    expect(res.body.database).toBe('down');
  });

  it('H4 answers an unauthenticated probe with the health response, not 401/403', async () => {
    app = await createApp(UNREACHABLE_URL);
    const res = await request(app.getHttpServer()).get('/health');
    expect([401, 403]).not.toContain(res.status);
    expect(res.body.status).toBe('degraded');
  });

  it('H5 never puts connection details from an error into the body', async () => {
    app = await createApp(UNREACHABLE_URL);
    jest.spyOn(DatabaseConnection.prototype, 'isUp', 'get').mockReturnValue(true);
    const ds = app.get<DataSource>(getDataSourceToken());
    jest.spyOn(ds, 'query').mockRejectedValue(new Error(`connect failed for ${UNREACHABLE_URL}`));
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(503);
    expect(Object.keys(res.body).sort()).toEqual(['database', 'status']);
    expect(res.text).not.toMatch(/topsecretpw|127\.0\.0\.1|postgres:/);
    // The request log line must not carry the connection details either.
    expect(logSpy.mock.calls.flat().join('')).not.toMatch(/topsecretpw|postgres:/);
  });

  describe('H12 /health keeps exactly status and database when APP_ENV is staging', () => {
    const prev = process.env.APP_ENV;
    beforeEach(() => {
      process.env.APP_ENV = 'staging';
    });
    afterEach(() => {
      if (prev === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prev;
    });

    itWithDb('with the database up', async () => {
      app = await createApp(process.env.DATABASE_URL as string);
      let res = await request(app.getHttpServer()).get('/health');
      for (let i = 0; i < 50 && res.status !== 200; i++) {
        await new Promise((r) => setTimeout(r, 100));
        res = await request(app.getHttpServer()).get('/health');
      }
      expect(res.status).toBe(200);
      expect(Object.keys(res.body).sort()).toEqual(['database', 'status']);
      expect(res.text).not.toContain('staging');
    });

    it('with the database unreachable', async () => {
      app = await createApp(UNREACHABLE_URL);
      const res = await request(app.getHttpServer()).get('/health');
      expect(res.status).toBe(503);
      expect(Object.keys(res.body).sort()).toEqual(['database', 'status']);
      expect(res.text).not.toContain('staging');
    });
  });

  it('H6 sets X-Request-Id on the API response too', async () => {
    app = await createApp(UNREACHABLE_URL);
    const res = await request(app.getHttpServer()).get('/health').set('X-Request-Id', 'abc-1');
    expect(res.headers['x-request-id']).toBe('abc-1');
  });
});
