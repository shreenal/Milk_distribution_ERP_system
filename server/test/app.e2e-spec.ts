import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { describe, it, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { Server } from 'node:http';

describe('AppController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    // supertest's own bind is not complete when it reads the address on this runtime; bind first.
    await app.listen(0);
  });

  it('GET / is not a route (C9b removed GET /api)', async () => {
    const server = app.getHttpServer() as Server;
    await request(server).get('/').expect(404);
  });

  afterEach(async () => {
    await app.close();
  });
});
