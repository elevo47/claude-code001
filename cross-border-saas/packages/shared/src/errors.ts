/**
 * Stable application error codes shared between API and clients.
 * Keep them short and grep-able. Never reuse a code.
 */
export const ERROR_CODES = {
  AUTH_REQUIRED: 'AUTH_REQUIRED',
  AUTH_INVALID: 'AUTH_INVALID',
  AUTH_FORBIDDEN: 'AUTH_FORBIDDEN',

  WORKSPACE_REQUIRED: 'WORKSPACE_REQUIRED',
  WORKSPACE_FORBIDDEN: 'WORKSPACE_FORBIDDEN',

  VALIDATION_FAILED: 'VALIDATION_FAILED',

  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',

  PLATFORM_API_FAILED: 'PLATFORM_API_FAILED',
  SOURCE_API_FAILED: 'SOURCE_API_FAILED',
  CARRIER_API_FAILED: 'CARRIER_API_FAILED',

  ILLEGAL_TRANSITION: 'ILLEGAL_TRANSITION',

  INTERNAL: 'INTERNAL',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.name = 'AppError';
  }
}
