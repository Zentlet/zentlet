import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FakeAiRateLimit, fakeAiProviders, FakeObjectGenerator } from '../../../../../shared/infrastructure/ai/fake-ai';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { GenerateCategoryStylesUseCase } from '../../../application/use-cases/generate-category-styles/generate-category-styles.use-case';
import { CategoryAiController } from '../category-ai.controller';

const USER_ID = 'user-1';
const ROUTE = '/api/ai/category-styles';

describe('CategoryAiController', () => {
  let testApp: HttpTestApp;
  let generator: FakeObjectGenerator;
  let rateLimit: FakeAiRateLimit;

  beforeEach(async () => {
    generator = new FakeObjectGenerator();
    rateLimit = new FakeAiRateLimit();
    testApp = await buildHttpTestApp({
      controllers: [CategoryAiController],
      providers: [GenerateCategoryStylesUseCase, ...fakeAiProviders(generator, rateLimit)],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('POST /api/ai/category-styles', () => {
    it('answers 401 without a session and neither counts an AI call nor calls the model', async () => {
      await request(testApp.app.getHttpServer()).post(ROUTE).send({ prompt: 'mascota' }).expect(401);

      expect(rateLimit.hits).toEqual([]);
      expect(generator.requests).toEqual([]);
    });

    it('answers 200 with the model options already sanitized, like apps/web', async () => {
      generator.answerWith({
        categories: [
          { icon: '🐶', color: '#1E3A8A' },
          { icon: '🐶', color: '#FDDCC4' },
          { icon: '🇵🇪', color: '#FDDCC4' },
          { icon: '🦴', color: '#FCE8B2' },
        ],
      });
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post(ROUTE).send({ prompt: 'mascota' }).expect(200);

      expect(response.body.categories.map((option: { icon: string }) => option.icon)).toEqual(['🐶', '🦴']);
      expect(response.body.categories[0].color).toMatch(/^#[0-9A-F]{6}$/);
      expect(response.body.categories[0].color).not.toBe('#1E3A8A');
      expect(response.body.categories[1]).toEqual({ icon: '🦴', color: '#FCE8B2' });
      expect(rateLimit.hits).toEqual([{ key: `ai:${USER_ID}`, limit: 30, windowMs: 60_000 }]);
    });

    it('trims the name, cuts it to 60 characters and wraps it in <categoria> in the apps/web prompt', async () => {
      generator.answerWith({ categories: [{ icon: '🍔', color: '#FDDCC4' }] });
      const agent = await testApp.signedInAs(USER_ID);

      await agent.post(ROUTE).send({ prompt: `  ${'a'.repeat(80)}  ` }).expect(200);

      const [modelRequest] = generator.requests;
      expect(modelRequest?.operation).toBe('category.generate');
      expect(modelRequest?.timeoutMs).toBe(10_000);
      expect(modelRequest?.prompt).toContain(`<categoria>${'a'.repeat(60)}</categoria>`);
      expect(modelRequest?.prompt).not.toContain('a'.repeat(61));
      expect(modelRequest?.prompt).toContain(
        'Eres diseñador de iconos de una app de finanzas personales en español (Perú y Latinoamérica).',
      );
    });

    it('answers a JSON null when no model option is valid, so the form uses its fallbacks', async () => {
      generator.answerWith({ categories: [{ icon: 'comida', color: 'rojo' }] });
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post(ROUTE).send({ prompt: 'comida' }).expect(200);

      expect(response.text).toBe('null');
    });

    it('answers a JSON null without calling the model when the AI quota is exhausted', async () => {
      rateLimit.exhaust();
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post(ROUTE).send({ prompt: 'comida' }).expect(200);

      expect(response.text).toBe('null');
      expect(generator.requests).toEqual([]);
    });

    it('answers 500 when the model fails, as the apps/web action throws', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      await agent.post(ROUTE).send({ prompt: 'comida' }).expect(500);
    });

    it('answers 422 "prompt: Empty prompt" for a blank name without counting an AI call', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      const response = await agent.post(ROUTE).send({ prompt: '   ' }).expect(422);

      expect(response.body.message).toBe('prompt: Empty prompt');
      expect(rateLimit.hits).toEqual([]);
      expect(generator.requests).toEqual([]);
    });

    it('answers 422 with the field path when the prompt is missing or not a string', async () => {
      const agent = await testApp.signedInAs(USER_ID);

      for (const body of [{}, { prompt: 42 }]) {
        const response = await agent.post(ROUTE).send(body).expect(422);
        expect(response.body.message).toMatch(/^prompt: /);
      }
      expect(generator.requests).toEqual([]);
    });
  });
});
