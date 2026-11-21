import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { AccessController } from './modules/access/access.controller';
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
import { randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

@Module({
  controllers: [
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

/** Starts the HTTP API. */
async function bootstrap(): Promise<void> {
  if (!process.env.DATABASE_URL || !process.env.MFA_ENCRYPTION_KEY) throw new Error('DATABASE_URL and MFA_ENCRYPTION_KEY are required');
  if (!/^[0-9a-fA-F]{64}$/.test(process.env.MFA_ENCRYPTION_KEY)) throw new Error('MFA_ENCRYPTION_KEY must be a 32-byte hex key');
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: true,
    credentials: true,
  });
  app.use((_request: Request, response: Response, next: NextFunction) => { response.setHeader('X-Request-Id', randomUUID()); next(); });
  app.setGlobalPrefix('api/v1');
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
}
void bootstrap();
