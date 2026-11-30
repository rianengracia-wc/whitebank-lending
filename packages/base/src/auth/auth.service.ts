import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import type { Repository } from 'typeorm';
import type { AuthUser, LoginResponse, Role, UserDto } from '@whitebank/core';
import { UserEntity } from '../entities';

const BAD_CREDENTIALS = 'The username or password is not correct.';
// Compared when the user does not exist so both failures cost the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const toDto = (u: UserEntity): UserDto => ({ id: u.id, username: u.username, fullName: u.fullName, role: u.role as Role });

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    private readonly jwt: JwtService,
  ) {}

  async login(username: string, password: string): Promise<LoginResponse> {
    const user = await this.users.findOne({ where: { username } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException(BAD_CREDENTIALS);
    const token = await this.jwt.signAsync({ sub: user.id, username: user.username, role: user.role });
    return { token, user: toDto(user) };
  }

  async me(auth: AuthUser): Promise<UserDto> {
    const user = await this.users.findOne({ where: { id: auth.id } });
    if (!user) throw new UnauthorizedException('The signed-in user no longer exists.');
    return toDto(user);
  }
}
