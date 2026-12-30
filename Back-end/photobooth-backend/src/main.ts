import { VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log', 'debug', 'verbose'],
    bodyParser: false,
  });

  // Profile avatars are sent as data URLs during development.
  app.use(express.json({ limit: '5mb' }));

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port') ?? 3000;
  const apiPrefix = configService.get<string>('app.apiPrefix') ?? 'api/v1';
  const appName = configService.get<string>('app.appName') ?? 'Photobooth API';
  const corsOrigin =
    configService.get<string>('app.corsOrigin') ??
    configService.get<string>('app.frontendUrl') ??
    'http://localhost:5173';
  const allowedOrigins =
    corsOrigin === '*'
      ? true
      : corsOrigin
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean);

  // Security
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // Compression
  app.use(compression());

  // CORS
  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Idempotency-Key',
      'Accept',
      'Accept-Language',
      'X-Requested-With',
    ],
    credentials: true,
  });

  // Global prefix (loại trừ /health để các dịch vụ cloud/load balancer có thể ping trực tiếp root /health)
  app.setGlobalPrefix(apiPrefix, {
    exclude: ['health'],
  });

  // API Versioning
  app.enableVersioning({ type: VersioningType.URI });

  // Swagger
  const swaggerConfig = new DocumentBuilder()
    .setTitle(appName)
    .setDescription(`API documentation cho ${appName}`)
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(`${apiPrefix}/docs`, app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  await app.listen(port);
  console.log(`🚀 Server đang chạy: http://localhost:${port}/${apiPrefix}`);
  console.log(`📚 Swagger docs: http://localhost:${port}/${apiPrefix}/docs`);
}

void bootstrap().catch((error: unknown) => {
  console.error('Failed to start Photobooth API', error);
  process.exitCode = 1;
});
