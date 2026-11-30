import bcrypt from 'bcryptjs';
import type { JwtService } from '@nestjs/jwt';
import type { Repository } from 'typeorm';
import type { UserEntity } from '../entities';
import { AuthService, LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS } from './auth.service';

const user = { id: 'u1', username: 'paolo', fullName: 'Paolo Tan', role: 'loan_officer', passwordHash: bcrypt.hashSync('right', 4) };

const make = () => {
  const users = { findOne: jest.fn(async ({ where }: { where: { username: string } }) => (where.username === 'paolo' ? user : null)) };
  const jwt = { signAsync: jest.fn(async () => 'token') };
  return new AuthService(users as unknown as Repository<UserEntity>, jwt as unknown as JwtService);
};

const fail = (svc: AuthService, name = 'paolo') => svc.login(name, 'wrong').catch((e: { getStatus(): number }) => e.getStatus());

describe('login rate limit', () => {
  afterEach(() => jest.restoreAllMocks());

  it('refuses with 429 after the allowed failures, even with the right password', async () => {
    const svc = make();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) expect(await fail(svc)).toBe(401);
    expect(await fail(svc)).toBe(429);
    await expect(svc.login('paolo', 'right')).rejects.toMatchObject({ status: 429 });
  });

  it('counts per username and a success clears the count', async () => {
    const svc = make();
    for (let i = 0; i < LOGIN_MAX_FAILURES - 1; i++) await fail(svc);
    expect((await svc.login('paolo', 'right')).token).toBe('token');
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) expect(await fail(svc)).toBe(401);
    expect(await fail(svc, 'nobody')).toBe(401);
  });

  it('allows sign-in again once the window has passed', async () => {
    const svc = make();
    const now = Date.now();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) await fail(svc);
    jest.spyOn(Date, 'now').mockReturnValue(now + LOGIN_WINDOW_MS + 1);
    expect((await svc.login('paolo', 'right')).token).toBe('token');
  });
});
