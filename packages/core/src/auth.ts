import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from './shared';

export const IS_PUBLIC_KEY = 'whitebank:public';
export const ROLES_KEY = 'whitebank:roles';

/** Opens a route (or a whole controller) to callers without a token. Everything else is closed (ADR-003 R1). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Allows only these roles; the roles guard answers 403 to anyone else. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** The signed-in user, set by the JWT guard from the verified token. */
export interface AuthUser {
  id: string;
  username: string;
  role: Role;
}

export interface AuthedRequest {
  method: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  user?: AuthUser;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined => ctx.switchToHttp().getRequest<AuthedRequest>().user,
);
