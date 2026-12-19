import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import 'dotenv/config';
import { StrictParamValidationPipe } from './common/pipes/strict-param-validation.pipe.js';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { NestExpressApplication } from '@nestjs/platform-express/interfaces/index.js';
import { performance } from 'node:perf_hooks';

async function bootstrap() {
  const totalStart = performance.now();

  const createStart = performance.now();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  console.log(
    `[startup] NestFactory.create: ${(performance.now() - createStart).toFixed(1)} ms`,
  );

  app.useBodyParser('json', { limit: '1mb' });
  // B1: default 0 (direct connection). Set it to the exact number of proxies.
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  app
    .getHttpAdapter()
    .getInstance()
    .set(
      'trust proxy',
      Number.isInteger(trustProxyHops) && trustProxyHops >= 0
        ? trustProxyHops
        : 0,
    );
  app.setGlobalPrefix('api');

  app.use(helmet());

  app.useGlobalPipes(
    new StrictParamValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  const allowedOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (allowedOrigins.length === 0) {
    throw new Error(
      'CORS_ORIGINS environment variable is not set. Provide a comma-separated list of allowed origins.',
    );
  }

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    exposedHeaders: ['Retry-After', 'x-request-id'],
  });

  // C1: API docs are off everywhere unless explicitly enabled.
  if (process.env.ENABLE_SWAGGER === 'true') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Milk Distribution API')
      .setDescription('API documentation for the Milk Distribution server')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const metadataModule = await import('./metadata.js');
    const evaluatedMetadata = await metadataModule.default();
    await SwaggerModule.loadPluginMetadata(() =>
      Promise.resolve(evaluatedMetadata),
    );

    const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);

    SwaggerModule.setup('docs', app, swaggerDocument, {
      useGlobalPrefix: true,
    });
  }

  app.enableShutdownHooks();

  const listenStart = performance.now();
  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(
    `[startup] app.listen: ${(performance.now() - listenStart).toFixed(1)} ms`,
  );
  console.log(
    `[startup] total bootstrap: ${(performance.now() - totalStart).toFixed(1)} ms`,
  );
}
void bootstrap();
