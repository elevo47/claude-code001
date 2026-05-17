import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { AppError, ERROR_CODES } from '@cbs/shared';

interface ErrorBody {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err: FastifyError, req: FastifyRequest, reply: FastifyReply) => {
    const requestId = req.id;

    if (err instanceof AppError) {
      reply.status(err.statusCode).send(<ErrorBody>{
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
      });
      return;
    }

    if (err instanceof ZodError) {
      reply.status(400).send(<ErrorBody>{
        code: ERROR_CODES.VALIDATION_FAILED,
        message: 'Request validation failed',
        details: err.flatten(),
        requestId,
      });
      return;
    }

    if ((err as FastifyError).validation) {
      reply.status(400).send(<ErrorBody>{
        code: ERROR_CODES.VALIDATION_FAILED,
        message: err.message,
        details: (err as FastifyError).validation,
        requestId,
      });
      return;
    }

    req.log.error({ err }, 'unhandled error');
    const status = (err as FastifyError).statusCode ?? 500;
    reply.status(status).send(<ErrorBody>{
      code: ERROR_CODES.INTERNAL,
      message: status >= 500 ? 'Internal server error' : err.message,
      requestId,
    });
  });

  app.setNotFoundHandler((req, reply) => {
    reply.status(404).send(<ErrorBody>{
      code: ERROR_CODES.NOT_FOUND,
      message: `Route ${req.method} ${req.url} not found`,
      requestId: req.id,
    });
  });
}
