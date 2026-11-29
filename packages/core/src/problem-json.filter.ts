import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { STATUS_CODES } from 'node:http';
import type { ProblemDetails } from './shared';
import { ValidationFailedException } from './validation';

interface Res {
  getHeader(name: string): unknown;
  status(code: number): Res;
  type(t: string): Res;
  json(body: unknown): void;
}

const UNIQUE_VIOLATION = '23505';
// Connection strings can sit inside driver error messages; never write them to the log.
const redact = (text: string): string => text.replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[redacted]');

/** Turns every error into RFC 9457 application/problem+json (api-errors spec). */
@Catch()
export class ProblemJsonFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemJsonFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<{ originalUrl?: string; url?: string }>();
    const res = http.getResponse<Res>();

    let status = 500;
    let detail = 'Something went wrong on our side. Please try again later.';
    let errors: ProblemDetails['errors'];
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      const message = typeof body === 'string' ? body : (body as { message?: string | string[] }).message;
      detail = Array.isArray(message) ? message.join('; ') : (message ?? exception.message);
      if (exception instanceof ValidationFailedException) errors = exception.errors;
      if (typeof body === 'object' && typeof (body as { code?: unknown }).code === 'string') code = (body as { code: string }).code;
    } else if ((exception as { driverError?: { code?: string } })?.driverError?.code === UNIQUE_VIOLATION) {
      status = 409;
      detail = 'This conflicts with a record that already exists.';
    } else {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(redact(`${err.name}: ${err.message}`), redact(err.stack ?? ''));
    }

    const problem: ProblemDetails = {
      type: 'about:blank',
      title: STATUS_CODES[status] ?? 'Error',
      status,
      detail,
      instance: (req.originalUrl ?? req.url ?? '').split('?')[0],
      requestId: res.getHeader('x-request-id') as string | undefined,
      ...(errors ? { errors } : {}),
      ...(code ? { code } : {}),
    };
    res.status(status).type('application/problem+json').json(problem);
  }
}
