import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Controller, Get, Module } from '@nestjs/common';
import { AccessController } from './modules/access/access.controller';

@Controller()
export class RootApiController {
  @Get()
  getRoot() {
    return {
      status: 'ok',
      service: 'VÉRITÉ Swiss Modern Luxury E-Commerce API',
      version: '1.0.0',
      storefront: 'http://localhost:3000',
      endpoints: {
        menu: '/api/v1/menu',
        home: '/api/v1/home',
        settings: '/api/v1/settings',
        dashboard: '/api/v1/dashboard/overview'
      }
    };
  }
}
import { SettingsController } from './modules/access/settings.controller';
import { AuditController } from './modules/access/audit.controller';
import { CatalogController } from './modules/catalog/catalog.controller';
import { MenuController } from './modules/catalog/menu.controller';
import { DashboardController } from './modules/reporting/dashboard.controller';
import { ReportsController } from './modules/reporting/reports.controller';
import { FulfillmentController } from './modules/fulfillment/fulfillment.controller';
import { InventoryController } from './modules/inventory/inventory.controller';
import { CmsController } from './modules/content/cms.controller';
import { HomeController } from './modules/content/home.controller';
import { PricingController } from './modules/pricing/pricing.controller';
import { OrdersController } from './modules/orders/orders.controller';
import { PaymentsController } from './modules/payments/payments.controller';
import { CustomersController } from './modules/customers/customers.controller';
import { AiController } from './modules/ai/ai.controller';
import { AiService } from './modules/ai/ai.service';
import { CatalogRepository } from './modules/catalog/catalog.repository';
import { CatalogService } from './modules/catalog/catalog.service';
import { PricingService } from './modules/pricing/pricing.service';
import { PricingRepository } from './modules/pricing/pricing.repository';
import { PaymentsService } from './modules/payments/payments.service';
import { PaymentsRepository } from './modules/payments/payments.repository';
import { CustomersService } from './modules/customers/customers.service';
import { CustomersRepository } from './modules/customers/customers.repository';
import { ReportingService } from './modules/reporting/reporting.service';
import { ReportingRepository } from './modules/reporting/reporting.repository';
import { FulfillmentService } from './modules/fulfillment/fulfillment.service';
import { FulfillmentRepository } from './modules/fulfillment/fulfillment.repository';
import { GoogleDriveService } from './platform/google-drive.service';
import { InventoryService } from './modules/inventory/inventory.service';
import { InventoryRepository } from './modules/inventory/inventory.repository';
import { ContentService } from './modules/content/content.service';
import { ContentRepository } from './modules/content/content.repository';
import { OrdersService } from './modules/orders/orders.service';
import { OrdersRepository } from './modules/orders/orders.repository';
import { SaveProductWorkflow } from './workflows/save-product.workflow';
import { SaveModifiersWorkflow } from './workflows/save-modifiers.workflow';
import { ChangeAvailabilityWorkflow } from './workflows/change-availability.workflow';
import { SaveCategoryWorkflow } from './workflows/save-category.workflow';
import { AccessService } from './modules/access/access.service';
import { AccessRepository } from './modules/access/access.repository';
import { closeDatabasePool } from './platform/database';
import { HttpExceptionFilter } from './platform/http-exception.filter';
import { randomUUID } from 'node:crypto';
import { gzipSync, deflateSync } from 'node:zlib';
import express, { type Request, type Response, type NextFunction } from 'express';

@Module({
  controllers: [
    RootApiController,
    AccessController,
    SettingsController,
    AuditController,
    CatalogController,
    MenuController,
    DashboardController,
    FulfillmentController,
    InventoryController,
    CmsController,
    HomeController,
    PricingController,
    OrdersController,
    PaymentsController,
    ReportsController,
    CustomersController,
    AiController,
  ],
  providers: [
    AiService,
    AccessService,
    AccessRepository,
    CatalogService,
    CatalogRepository,
    PricingService,
    PricingRepository,
    PaymentsService,
    PaymentsRepository,
    CustomersService,
    CustomersRepository,
    ReportingService,
    ReportingRepository,
    FulfillmentService,
    FulfillmentRepository,
    InventoryService,
    InventoryRepository,
    GoogleDriveService,
    ContentService,
    ContentRepository,
    OrdersService,
    OrdersRepository,
    SaveProductWorkflow,
    SaveModifiersWorkflow,
    ChangeAvailabilityWorkflow,
    SaveCategoryWorkflow,
  ],
})
class AppModule {}

/** Starts the HTTP API with security hardening, compression, keep-alive tuning, and shared pool lifecycle. */
async function bootstrap(): Promise<void> {
  if (!process.env.DATABASE_URL || !process.env.MFA_ENCRYPTION_KEY) throw new Error('DATABASE_URL and MFA_ENCRYPTION_KEY are required');
  if (!/^[0-9a-fA-F]{64}$/.test(process.env.MFA_ENCRYPTION_KEY)) throw new Error('MFA_ENCRYPTION_KEY must be a 32-byte hex key');

  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Remove Express footprint header & enable trust proxy
  const httpAdapter = app.getHttpAdapter();
  if (typeof (httpAdapter as any)?.getInstance === 'function') {
    const expressApp = (httpAdapter as any).getInstance();
    expressApp?.disable?.('x-powered-by');
    expressApp?.set?.('trust proxy', 1);
  }

  // Request payload limits to protect against DoS (2MB default; 20MB only for direct Drive upload)
  app.use('/api/v1/cms/media/upload-drive', express.json({ limit: '20mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Catch body-parser PayloadTooLargeError before NestJS router
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!err) return next();
    const errObj = typeof err === 'object' ? (err as Record<string, unknown>) : null;
    if (
      errObj?.type === 'entity.too.large' ||
      errObj?.status === 413 ||
      errObj?.statusCode === 413 ||
      errObj?.name === 'PayloadTooLargeError'
    ) {
      const incomingReqId = (req.header('x-request-id') as string) || (req.header('X-Request-Id') as string);
      const requestId =
        incomingReqId && /^[a-zA-Z0-9_-]{1,64}$/.test(incomingReqId) ? incomingReqId : randomUUID();
      res.setHeader('X-Request-Id', requestId);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('X-XSS-Protection', '0');
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.removeHeader('X-Powered-By');
      res.status(413).json({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Kích thước dữ liệu gửi lên vượt quá giới hạn cho phép.',
        },
        meta: { requestId },
      });
      return;
    }
    next(err);
  });

  // Global Exception Filter for standardized OWASP error envelopes
  app.useGlobalFilters(new HttpExceptionFilter());

  // CORS configuration: explicit allowed origins, credentials enabled, no wildcard
  const configuredOrigins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const defaultOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ];
  if (process.env.STOREFRONT_PORT) {
    defaultOrigins.push(`http://localhost:${process.env.STOREFRONT_PORT}`);
    defaultOrigins.push(`http://127.0.0.1:${process.env.STOREFRONT_PORT}`);
  }
  if (process.env.STOREFRONT_URL) {
    try {
      defaultOrigins.push(new URL(process.env.STOREFRONT_URL).origin);
    } catch {
      defaultOrigins.push(process.env.STOREFRONT_URL);
    }
  }

  const allowedOrigins = Array.from(new Set([...defaultOrigins, ...configuredOrigins]));

  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Allow non-browser requests with no origin (mobile clients, curl, cron)
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id', 'Idempotency-Key', 'X-Cart-Id'],
    exposedHeaders: ['X-Request-Id', 'X-Response-Time'],
    maxAge: 86400,
  });

  // Performance and OWASP Security headers middleware
  app.use((request: Request, response: Response, next: NextFunction) => {
    const start = process.hrtime.bigint();
    const incomingReqId = (request.header('x-request-id') as string) || (request.header('X-Request-Id') as string);
    const requestId = incomingReqId && /^[a-zA-Z0-9_-]{1,64}$/.test(incomingReqId)
      ? incomingReqId
      : randomUUID();

    response.setHeader('X-Request-Id', requestId);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('X-XSS-Protection', '0');
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.removeHeader('X-Powered-By');
    response.removeHeader('x-powered-by');

    const originalSend = response.send.bind(response);
    response.send = (body: any): Response => {
      if (!response.headersSent) {
        response.removeHeader('X-Powered-By');
        response.removeHeader('x-powered-by');
        const durationNs = process.hrtime.bigint() - start;
        const durationMs = (Number(durationNs) / 1e6).toFixed(2);
        response.setHeader('X-Response-Time', `${durationMs}ms`);
      }

      if (!body || response.headersSent) {
        return originalSend(body);
      }

      const acceptEncoding = request.headers['accept-encoding'] || '';
      const contentType = (response.getHeader('content-type') as string) || '';
      const isCompressible = typeof body === 'string' || Buffer.isBuffer(body);

      // Only compress payload > 1KB for text and JSON to maximize bandwidth without wasting CPU on tiny replies
      if (isCompressible && typeof acceptEncoding === 'string' && (contentType.includes('json') || contentType.includes('text'))) {
        const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
        if (buffer.length > 1024) {
          if (acceptEncoding.includes('gzip')) {
            response.setHeader('Content-Encoding', 'gzip');
            response.setHeader('Vary', 'Accept-Encoding');
            response.removeHeader('Content-Length');
            return originalSend(gzipSync(buffer));
          } else if (acceptEncoding.includes('deflate')) {
            response.setHeader('Content-Encoding', 'deflate');
            response.setHeader('Vary', 'Accept-Encoding');
            response.removeHeader('Content-Length');
            return originalSend(deflateSync(buffer));
          }
        }
      }

      return originalSend(body);
    };

    next();
  });

  app.setGlobalPrefix('api/v1');
  const port = Number(process.env.PORT ?? 3001);
  const server = await app.listen(port);

  // HTTP Keep-Alive & timeout tuning for low-latency connection reuse
  if (server && 'keepAliveTimeout' in server) {
    (server as any).keepAliveTimeout = 65000;
    (server as any).headersTimeout = 66000;
  }

  // Graceful shutdown handling
  app.enableShutdownHooks();
  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await app.close();
    await closeDatabasePool();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
bootstrap().catch((err) => {
  console.error('Failed to bootstrap API:', err);
  process.exit(1);
});
