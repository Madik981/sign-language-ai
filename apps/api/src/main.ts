import 'reflect-metadata';
import { Module, Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { NestFactory, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { json, Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Db } from './db';
import {
  Identity,
  IdentityController,
  AuthGuard,
  EditorGuard,
  ReviewerGuard,
  SessionAccessGuard,
} from './identity';
import { AccountsController } from './accounts';
import { DictionaryDraftsController } from './dictionary-drafts';
import { DictionaryReviewController } from './dictionary-review';
import { CatalogController } from './catalog';
import { TranslationController } from './translation';
import { LearningController } from './learning';
import { SafeErrors } from './validation';
import { mlHealth } from './ml';
import { webOrigins } from './origins';
@Controller('health')
class HealthController {
  constructor(private readonly db: Db) {}
  @Get() async health() {
    try {
      await this.db.query('SELECT 1 FROM app.lessons LIMIT 1');
      return {
        status: 'ok',
        database: 'connected',
        recognition: (await mlHealth()) ? 'available' : 'unavailable',
      };
    } catch {
      throw new ServiceUnavailableException('Database unavailable or migrations missing');
    }
  }
}
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 180 }])],
  controllers: [
    HealthController,
    AccountsController,
    IdentityController,
    CatalogController,
    DictionaryDraftsController,
    DictionaryReviewController,
    TranslationController,
    LearningController,
  ],
  providers: [
    Db,
    Identity,
    AuthGuard,
    EditorGuard,
    ReviewerGuard,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionAccessGuard },
  ],
})
class AppModule {}
async function bootstrap() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.setGlobalPrefix('v1');
  app.use(helmet());
  app.use(json({ limit: '32kb' }));
  app.use(cookieParser());
  const origins = webOrigins(
    process.env.WEB_ORIGIN || 'http://localhost:3000',
    process.env.NODE_ENV === 'production',
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      (req.headers['x-signa-client'] !== 'web' ||
        (req.headers.origin && !origins.includes(req.headers.origin)))
    ) {
      res.status(403).json({ message: 'Недопустимый источник запроса' });
      return;
    }
    next();
  });
  app.enableCors({
    origin: origins,
    credentials: true,
    allowedHeaders: ['Content-Type', 'X-Signa-Client'],
  });
  app.useGlobalFilters(new SafeErrors());
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT || 4000), '127.0.0.1');
}
void bootstrap();
