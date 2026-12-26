import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { AppModule } from './app.module';
import { assertConfig, config } from './config';

export async function createApp() {
  assertConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true, logger: process.env.NODE_ENV === 'test' ? ['error'] : undefined });
  app.set('trust proxy', 1);
  app.use((req: any, res: any, next: () => void) => {
    req.traceId = randomUUID(); res.setHeader('X-Trace-Id', req.traceId);
    const t = Date.now();
    res.on('finish', () => { if (process.env.NODE_ENV !== 'test' && req.path !== '/api/v1/health') console.log(JSON.stringify({ time: new Date().toISOString(), traceId: req.traceId, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - t })); });
    next();
  });
  app.use(helmet({ contentSecurityPolicy: false, hsts: config.cookieSecure, crossOriginResourcePolicy: { policy: 'same-site' } }), cookieParser());
  app.enableCors({ origin: new URL(config.publicUrl).origin, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: true }));
  app.useStaticAssets(resolve(config.uploadDir), { prefix: '/media/', maxAge: '365d', immutable: true, index: false });
  app.enableShutdownHooks();
  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('CIAO CIAO API').setVersion('1.0').setDescription('Montants en millimes (1 DT = 1000). Dates ISO 8601 UTC.').build());
  SwaggerModule.setup('api/docs', app, doc);
  return app;
}
if (require.main === module) createApp().then((a) => a.listen(config.port, '0.0.0.0')).then(() => new Logger('API').log(`API prête sur le port ${config.port}`)).catch((e) => { console.error(e); process.exit(1); });
