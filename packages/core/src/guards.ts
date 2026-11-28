import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthedRequest, IS_PUBLIC_KEY, ROLES_KEY } from './auth';
import { ROLES, type Role } from './shared';

/**
 * Default deny: every route needs a valid token unless it carries @Public() or is the health probe.
 * The health probe is matched by method and path so the S0 controller needs no change.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const open = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (open || (req.method === 'GET' && req.path === '/health')) return true;

    const header = req.headers.authorization;
    const [scheme, token] = typeof header === 'string' ? header.split(' ') : [];
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Authentication required. Sign in and send the token as a Bearer token.');
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; username: string; role: Role }>(token);
      if (!payload.sub || !ROLES.includes(payload.role)) throw new Error('bad payload');
      req.user = { id: payload.sub, username: payload.username, role: payload.role };
    } catch {
      throw new UnauthorizedException('The token is invalid or has expired. Sign in again.');
    }
    return true;
  }
}

/** Enforces @Roles(...). A route without @Roles accepts any signed-in user. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!roles?.length) return true;
    const user = context.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user || !roles.includes(user.role)) {
      throw new ForbiddenException('Your role is not allowed to perform this action.');
    }
    return true;
  }
}
