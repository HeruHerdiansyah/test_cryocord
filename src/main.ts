import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import { GlobalValidationPipe } from './common/pipes/validation.pipe';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { SerializerInterceptor } from './common/interceptors/serializer.interceptor';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.setGlobalPrefix('api');
  app.useGlobalPipes(GlobalValidationPipe);
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(
    new ResponseInterceptor(),
    new SerializerInterceptor(),
  );
  app.enableCors();

  app.useStaticAssets(join(__dirname, '..', 'public'));

  const config = new DocumentBuilder()
    .setTitle('CRM + ERPNext Integration')
    .setDescription(
      'CRM backend prototype with ERPNext sales invoice integration. ' +
        'Covers lead management, contracts, e-signature, invoicing, and payment tracking.\n\n' +
        '## API Response Format\n\n' +
        'All responses follow a standardized format:\n\n' +
        '**Success (single):** `{ success: true, message: string, data: T }`\n\n' +
        '**Success (paginated):** `{ success: true, message: string, data: T[], meta: { total, page, limit, totalPages } }`\n\n' +
        '**Error:** `{ success: false, message: string, errors?: [{ field?, message }] }`',
    )
    .setVersion('1.0')
    .addTag('leads', 'Lead management and sales pipeline')
    .addTag('contracts', 'Contract lifecycle management')
    .addTag('webhooks', 'External webhook handlers (e-signature, payment)')
    .addTag('outbox', 'Outbox event management and retry')
    .addServer('http://localhost:3000', 'Local Development')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      tagsSorter: 'alpha',
      operationsSorter: 'method',
    },
    customSiteTitle: 'CRM + ERPNext API Documentation',
  });

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Application running on http://localhost:${port}`);
  console.log(`Swagger UI: http://localhost:${port}/api/docs`);
  console.log(`Dashboard: http://localhost:${port}/index.html`);
}
bootstrap();
