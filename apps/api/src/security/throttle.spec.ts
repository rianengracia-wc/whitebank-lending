import { Controller, Get, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController, AuthService } from '@whitebank/base';
import request from 'supertest';
import { AppThrottlerGuard } from './throttler.guard';

@Controller('ping')
class PingController {
  @Get() ping() {
    return { ok: true };
  }
}

const build = async (limit: number, ttl: number): Promise<INestApplication> => {
  const mod = await Test.createTestingModule({
    imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl, limit }] })],
    controllers: [AuthController, PingController],
    providers: [{ provide: AuthService, useValue: { login: async () => ({ token: 't' }) } }, { provide: APP_GUARD, useClass: AppThrottlerGuard }],
  }).compile();
  const app = mod.createNestApplication();
  await app.init();
  return app;
};

describe('rate limiting', () => {
  describe('every route', () => {
    let app: INestApplication;
    beforeAll(async () => {
      app = await build(2, 400);
    });
    afterAll(() => app.close());

    it('AC-RL-01 a client over the limit gets 429 with a readable message, and AC-RL-02 is served again once the window has passed', async () => {
      const ping = () => request(app.getHttpServer()).get('/ping');
      expect((await ping()).status).toBe(200);
      expect((await ping()).status).toBe(200);
      const limited = await ping();
      expect(limited.status).toBe(429);
      expect(limited.text).toMatch(/Too many requests. Wait a minute and try again./);
      await new Promise((r) => setTimeout(r, 500));
      expect((await ping()).status).toBe(200);
    });
  });

  describe('sign-in', () => {
    let app: INestApplication;
    beforeAll(async () => {
      app = await build(1000, 60000);
    });
    afterAll(() => app.close());

    it('AC-RL-03 the eleventh attempt for one username is 429, and AC-RL-04 another username still gets in', async () => {
      const send = (username = 'paolo') => request(app.getHttpServer()).post('/auth/login').send({ username, password: 'x' });
      for (let i = 0; i < 10; i++) expect((await send()).status).toBe(200);
      expect((await send()).status).toBe(429);
      expect((await send('rina')).status).toBe(200);
    });
  });
});
