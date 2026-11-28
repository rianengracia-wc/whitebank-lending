import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ROLES, type AuthUser, CurrentUser, LoginRequest, Public, Roles } from '@whitebank/core';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
