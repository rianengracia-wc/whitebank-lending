import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import type { Repository } from 'typeorm';
import type { AuthUser, LoginResponse, Role, UserDto } from '@whitebank/core';
import { UserEntity } from '../entities';

const BAD_CREDENTIALS = 'The username or password is not correct.';
// Compared when the user does not exist so both failures cost the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// shortcut: failures are counted in this process, so the limit resets on restart and is per instance; use a shared store if the API scales out.
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const toDto = (u: UserEntity): UserDto => ({ id: u.id, username: u.username, fullName: u.fullName, role: u.role as Role });

@Injectable()
export class AuthService {
  private readonly failures = new Map<string, { count: number; resetAt: number }>();

  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    private readonly jwt: JwtService,
  ) {}

  async login(username: string, password: string): Promise<LoginResponse> {
    const now = Date.now();
    const failed = this.failures.get(username);
    const live = failed && failed.resetAt > now ? failed : undefined;
    if (live && live.count >= LOGIN_MAX_FAILURES) {
      throw new HttpException('Too many failed sign-in attempts. Try again in a few minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const user = await this.users.findOne({ where: { username } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      this.failures.set(username, { count: (live?.count ?? 0) + 1, resetAt: live?.resetAt ?? now + LOGIN_WINDOW_MS });
      throw new UnauthorizedException(BAD_CREDENTIALS);
    }
    this.failures.delete(username);
    const token = await this.jwt.signAsync({ sub: user.id, username: user.username, role: user.role });
    return { token, user: toDto(user) };
  }

  async me(auth: AuthUser): Promise<UserDto> {
    const user = await this.users.findOne({ where: { id: auth.id } });
    if (!user) throw new UnauthorizedException('The signed-in user no longer exists.');
    return toDto(user);
  }
}
