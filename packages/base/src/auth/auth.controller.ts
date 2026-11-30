import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLES, type AuthUser, CurrentUser, LoginRequest, Public, Roles } from '@whitebank/core';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Guessing a password is the abuse that matters most: far fewer tries than the global limit.
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() body: LoginRequest) {
    return this.auth.login(body.username, body.password);
  }

  @Roles(...ROLES)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }
}
