import { ConsoleLogger, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const isProduction = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // One JSON object per line in production so Cloud Logging parses severity and fields.
    logger: new ConsoleLogger({ json: isProduction, colors: !isProduction }),
  });
  const config = app.get(ConfigService);

  // Cloud Run sits behind Google's front end: trust one proxy hop for client IP and `secure` cookies.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // Lets Prisma disconnect and in-flight jobs finish when Cloud Run sends SIGTERM.
  app.enableShutdownHooks();

  app.setGlobalPrefix('api/v1');
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cookieParser());
  app.enableCors({
    origin: String(config.get('CORS_ORIGINS', 'http://localhost:3000'))
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerEnabled = !isProduction && config.get('SWAGGER_ENABLED', true) !== false;
  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('vCraft API')
      .setDescription('API triển lãm số và thương mại thủ công làng nghề mây tre đan Phú Vinh')
      .setVersion('1.0')
      .addCookieAuth(config.get<string>('SESSION_COOKIE_NAME', 'vcraft_session'))
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, swaggerConfig), {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  const port = Number(config.get('PORT', 3001));
  await app.listen(port, '0.0.0.0');

  const logger = new Logger('Bootstrap');
  logger.log(`vCraft API listening on http://localhost:${port}/api/v1`);
  if (swaggerEnabled) logger.log(`Swagger UI at http://localhost:${port}/api/docs`);
  logger.log(
    `Scheduler mode: ${config.get('SCHEDULER_MODE')} · Storage: ${config.get('STORAGE_DRIVER')}`,
  );
}

void bootstrap();
