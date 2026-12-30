import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ENV } from './config/config.module.js';
import type { Env } from './config/env.js';
import { configureHttp } from './http/configure-http.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
configureHttp(app);
app.setGlobalPrefix('api');
app.enableShutdownHooks();
await app.listen(app.get<Env>(ENV).PORT);
