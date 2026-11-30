import { HttpException, ValidationError, ValidationPipe } from '@nestjs/common';
import type { FieldError } from './shared';

export class ValidationFailedException extends HttpException {
  constructor(readonly errors: FieldError[]) {
    super('The request has invalid fields.', 422);
  }
}

function flatten(errors: ValidationError[], parent = ''): FieldError[] {
  return errors.flatMap((e) => {
    const field = parent ? `${parent}.${e.property}` : e.property;
    const first = Object.values(e.constraints ?? {})[0];
    return [...(first ? [{ field, message: first }] : []), ...flatten(e.children ?? [], field)];
  });
}

/** Failures become 422 with one {field, message} per invalid field; unknown properties are dropped. */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: (errors) => new ValidationFailedException(flatten(errors)),
  });
}
