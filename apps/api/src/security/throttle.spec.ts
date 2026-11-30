import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController, AuthService } from '@whitebank/base';
import request from 'supertest';
import { AppThrottlerGuard } from './throttler.guard';

describe('rate limiting', () => {
  let app: INestApplication;
  const login = jest.fn(async () => ({ token: 't' }));

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 1000 }] })],
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: { login } }, { provide: APP_GUARD, useClass: AppThrottlerGuard }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());

  it('sign-in answers 429 after ten attempts for one username, but other usernames still get in', async () => {
    const send = (username = 'paolo') => request(app.getHttpServer()).post('/auth/login').send({ username, password: 'x' });
    for (let i = 0; i < 10; i++) expect((await send()).status).toBe(200);
    const limited = await send();
    expect(limited.status).toBe(429);
    expect(limited.body.detail ?? limited.text).toMatch(/Too many requests/);
    expect((await send('rina')).status).toBe(200);
  });
});
