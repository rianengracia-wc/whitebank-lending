import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Counts per client IP, except sign-in, which counts per IP and username: the staff console reaches the API from
 * one shared address, so an IP-only count would let one person's wrong passwords lock everyone out.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: { ip?: string; originalUrl?: string; body?: { username?: unknown } }): Promise<string> {
    const user = req.originalUrl?.split('?')[0] === '/auth/login' ? req.body?.username : undefined;
    return typeof user === 'string' ? `${req.ip}:${user.slice(0, 64)}` : (req.ip ?? '');
  }
}
