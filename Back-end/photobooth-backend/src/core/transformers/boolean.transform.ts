import { Transform } from 'class-transformer';

/**
 * Parse boolean reliably under NestJS ValidationPipe with `enableImplicitConversion: true`.
 * Reads from `obj[key]` because implicit conversion runs `Boolean(value)` (converting `'false'` to `true`)
 * before passing `value` into `@Transform`.
 */
export function parseOptionalBoolean(raw: unknown, invalidAsUndefined = false): unknown {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (raw === 'true' || raw === true || raw === '1' || raw === 1) return true;
  if (raw === 'false' || raw === false || raw === '0' || raw === 0) return false;
  return invalidAsUndefined ? undefined : raw;
}

export function TransformOptionalBoolean(invalidAsUndefined = false): PropertyDecorator {
  return Transform(({ obj, key }) => parseOptionalBoolean(obj?.[key], invalidAsUndefined));
}
