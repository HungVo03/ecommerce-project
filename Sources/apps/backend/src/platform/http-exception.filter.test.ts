import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

function createMockHost(requestHeaders: Record<string, string> = {}) {
  const headers: Record<string, string> = { ...requestHeaders };
  const responseHeaders: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: any = null;

  const mockRequest: any = {
    header: (name: string) => headers[name.toLowerCase()] ?? headers[name],
    headers,
  };

  const mockResponse: any = {
    headersSent: false,
    setHeader: (name: string, value: string) => {
      responseHeaders[name.toLowerCase()] = value;
      return mockResponse;
    },
    getHeader: (name: string) => responseHeaders[name.toLowerCase()],
    removeHeader: (name: string) => {
      delete responseHeaders[name.toLowerCase()];
      return mockResponse;
    },
    status: (code: number) => {
      statusCode = code;
      return mockResponse;
    },
    json: (body: any) => {
      jsonBody = body;
      return mockResponse;
    },
  };

  const mockHost: any = {
    switchToHttp: () => ({
      getRequest: () => mockRequest,
      getResponse: () => mockResponse,
    }),
  };

  return {
    mockHost,
    mockRequest,
    mockResponse,
    getStatusCode: () => statusCode,
    getJsonBody: () => jsonBody,
    getResponseHeaders: () => responseHeaders,
  };
}

test('HttpExceptionFilter converts unexpected error to 500 INTERNAL_ERROR without leaking stack trace', () => {
  const filter = new HttpExceptionFilter();
  const context = createMockHost({ 'x-request-id': 'req-test-123' });

  const sensitiveError = new Error('FATAL: relation "staff_members" does not exist at query execution');
  filter.catch(sensitiveError, context.mockHost);

  assert.equal(context.getStatusCode(), HttpStatus.INTERNAL_SERVER_ERROR);
  const body = context.getJsonBody();
  assert.equal(body.error.code, 'INTERNAL_ERROR');
  assert.equal(body.error.message, 'Hệ thống đang bận, vui lòng thử lại sau.');
  assert.equal(body.meta.requestId, 'req-test-123');
  assert.ok(!JSON.stringify(body).includes('staff_members'));
  assert.ok(!JSON.stringify(body).includes('FATAL'));
});

test('HttpExceptionFilter converts database/pg error safely', () => {
  const filter = new HttpExceptionFilter();
  const context = createMockHost();

  const pgError = {
    name: 'DatabaseError',
    code: '23505',
    detail: 'Key (username)=(tester) already exists in table "staff_members".',
    table: 'staff_members',
    schema: 'public',
  };
  filter.catch(pgError, context.mockHost);

  assert.equal(context.getStatusCode(), 500);
  const body = context.getJsonBody();
  assert.equal(body.error.code, 'INTERNAL_ERROR');
  assert.equal(body.error.message, 'Hệ thống đang bận, vui lòng thử lại sau.');
  assert.ok(body.meta.requestId);
  assert.ok(!JSON.stringify(body).includes('staff_members'));
  assert.ok(!JSON.stringify(body).includes('tester'));
});

test('HttpExceptionFilter preserves structured 4xx HttpException and requestId', () => {
  const filter = new HttpExceptionFilter();
  const context = createMockHost({ 'x-request-id': 'trace-abc-456' });

  const customHttpException = new HttpException(
    { error: { code: 'FORBIDDEN', message: 'Không có quyền thực hiện.' } },
    HttpStatus.FORBIDDEN
  );
  filter.catch(customHttpException, context.mockHost);

  assert.equal(context.getStatusCode(), 403);
  const body = context.getJsonBody();
  assert.equal(body.error.code, 'FORBIDDEN');
  assert.equal(body.error.message, 'Không có quyền thực hiện.');
  assert.equal(body.meta.requestId, 'trace-abc-456');
});

test('HttpExceptionFilter normalizes BadRequestException', () => {
  const filter = new HttpExceptionFilter();
  const context = createMockHost();

  const badRequest = new BadRequestException();
  filter.catch(badRequest, context.mockHost);

  assert.equal(context.getStatusCode(), 400);
  const body = context.getJsonBody();
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.ok(body.meta.requestId);
});

test('HttpExceptionFilter attaches OWASP security headers to error responses', () => {
  const filter = new HttpExceptionFilter();
  const context = createMockHost();
  context.mockResponse.setHeader('X-Powered-By', 'Express');

  filter.catch(new BadRequestException(), context.mockHost);

  const headers = context.getResponseHeaders();
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['x-xss-protection'], '0');
  assert.equal(headers['strict-transport-security'], 'max-age=31536000; includeSubDomains');
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.equal(headers['x-powered-by'], undefined);
  assert.ok(headers['x-request-id']);
});
