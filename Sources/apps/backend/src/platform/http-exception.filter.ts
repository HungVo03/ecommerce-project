import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

/**
 * Standard error response envelope complying with CODE_RULES.md and OWASP recommendations.
 * Prevents internal details, database structures, and stack traces from leaking to clients.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // Retrieve or establish requestId
    const headerReqId =
      (response.getHeader('x-request-id') as string) ||
      (response.getHeader('X-Request-Id') as string) ||
      (request.header('x-request-id') as string) ||
      (request.header('X-Request-Id') as string);

    const requestId =
      headerReqId && /^[a-zA-Z0-9_-]{1,64}$/.test(headerReqId)
        ? headerReqId
        : randomUUID();

    // Ensure security headers even on error responses
    response.setHeader('X-Request-Id', requestId);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('X-XSS-Protection', '0');
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.removeHeader('X-Powered-By');
    response.removeHeader('x-powered-by');

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorCode = 'INTERNAL_ERROR';
    let errorMessage = 'Hệ thống đang bận, vui lòng thử lại sau.';
    let errorDetails: unknown = undefined;

    const errObj = exception && typeof exception === 'object' ? (exception as Record<string, unknown>) : null;
    const isPayloadTooLarge =
      errObj?.type === 'entity.too.large' ||
      errObj?.status === 413 ||
      errObj?.statusCode === 413 ||
      errObj?.name === 'PayloadTooLargeError';

    if (isPayloadTooLarge) {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      errorCode = 'PAYLOAD_TOO_LARGE';
      errorMessage = 'Kích thước dữ liệu gửi lên vượt quá giới hạn cho phép.';
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();

      if (status >= 500) {
        // Unexpected 500 within HttpException: sanitize and never leak internal stack or SQL
        status = HttpStatus.INTERNAL_SERVER_ERROR;
        errorCode = 'INTERNAL_ERROR';
        errorMessage = 'Hệ thống đang bận, vui lòng thử lại sau.';
        this.logger.error(
          `[RequestId: ${requestId}] Internal HttpException 5xx: ${exception.message}`,
          exception.stack,
        );
      } else if (typeof res === 'object' && res !== null) {
        const resObj = res as Record<string, unknown>;
        if (resObj.error && typeof resObj.error === 'object') {
          // Handled structured error: { error: { code, message, details? } }
          const innerError = resObj.error as Record<string, unknown>;
          errorCode = (innerError.code as string) ?? this.mapStatusToCode(status);
          errorMessage = (innerError.message as string) ?? exception.message;
          errorDetails = innerError.details;
        } else if (typeof resObj.error === 'string') {
          errorCode = resObj.error === 'Bad Request' ? 'VALIDATION_ERROR' : resObj.error;
          errorMessage = Array.isArray(resObj.message)
            ? resObj.message.join(', ')
            : ((resObj.message as string) ?? exception.message);
        } else if (resObj.code && typeof resObj.code === 'string') {
          errorCode = resObj.code;
          errorMessage = (resObj.message as string) ?? exception.message;
        } else if (resObj.message) {
          errorCode = this.mapStatusToCode(status);
          errorMessage = Array.isArray(resObj.message)
            ? resObj.message.join(', ')
            : String(resObj.message);
        } else {
          errorCode = this.mapStatusToCode(status);
          errorMessage = exception.message;
        }
      } else if (typeof res === 'string') {
        errorCode = this.mapStatusToCode(status);
        errorMessage = res;
      }
    } else {
      // Unhandled exception, database error (pg), or syntax/runtime error
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      errorCode = 'INTERNAL_ERROR';
      errorMessage = 'Hệ thống đang bận, vui lòng thử lại sau.';

      // Internal logging for diagnostics with requestId; sensitive details never leak to client
      const stack = exception instanceof Error ? (exception.stack ?? exception.message) : String(exception);
      this.logger.error(`[RequestId: ${requestId}] Unhandled exception: ${stack}`);
    }

    const payload: {
      error: {
        code: string;
        message: string;
        details?: unknown;
      };
      meta: {
        requestId: string;
      };
    } = {
      error: {
        code: errorCode,
        message: errorMessage,
        ...(errorDetails !== undefined ? { details: errorDetails } : {}),
      },
      meta: {
        requestId,
      },
    };

    if (!response.headersSent) {
      response.status(status).json(payload);
    }
  }

  private mapStatusToCode(status: number): string {
    switch (status) {
      case 400:
        return 'VALIDATION_ERROR';
      case 401:
        return 'UNAUTHENTICATED';
      case 403:
        return 'FORBIDDEN';
      case 404:
        return 'NOT_FOUND';
      case 409:
        return 'VERSION_CONFLICT';
      case 413:
        return 'PAYLOAD_TOO_LARGE';
      case 422:
        return 'UNPROCESSABLE_ENTITY';
      case 429:
        return 'RATE_LIMITED';
      default:
        return status >= 500 ? 'INTERNAL_ERROR' : `HTTP_${status}`;
    }
  }
}
