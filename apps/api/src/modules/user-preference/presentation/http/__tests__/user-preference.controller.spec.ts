import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { GetUserPreferenceUseCase } from '../../../application/use-cases/get-user-preference/get-user-preference.use-case';
import { UpdateUserPreferenceUseCase } from '../../../application/use-cases/update-user-preference/update-user-preference.use-case';
import { UserPreferenceRepository } from '../../../domain/user-preference.repository';
import { InMemoryUserPreferenceRepository } from '../../../infrastructure/in-memory-user-preference.repository';
import { UserPreferenceController } from '../user-preference.controller';

const PREFERENCES_PATH = '/api/account/preferences';

describe('UserPreferenceController (api/account/preferences)', () => {
  let testApp: HttpTestApp;
  let userPreferenceRepository: InMemoryUserPreferenceRepository;

  beforeEach(async () => {
    userPreferenceRepository = new InMemoryUserPreferenceRepository();
    testApp = await buildHttpTestApp({
      controllers: [UserPreferenceController],
      providers: [
        GetUserPreferenceUseCase,
        UpdateUserPreferenceUseCase,
        { provide: UserPreferenceRepository, useValue: userPreferenceRepository },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET', () => {
    it('answers 401 without a session', async () => {
      const response = await request(testApp.app.getHttpServer()).get(PREFERENCES_PATH).expect(401);

      expect(response.body.message).toBe('Unauthorized');
    });

    it('answers 200 with a JSON null when the user has never saved preferences, like apps/web', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get(PREFERENCES_PATH).expect(200);

      expect(response.headers['content-type']).toMatch(/application\/json/);
      expect(response.text).toBe('null');
    });

    it('answers 200 with the stored preferences', async () => {
      await userPreferenceRepository.upsert('user-1', { language: 'en', currency: 'USD', timezone: 'Europe/Madrid' });
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get(PREFERENCES_PATH).expect(200);

      expect(response.body).toEqual({ language: 'en', currency: 'USD', timezone: 'Europe/Madrid', extras: {} });
    });

    it('never shows one user the preferences of another', async () => {
      await userPreferenceRepository.upsert('user-1', { currency: 'EUR' });
      const otherAgent = await testApp.signedInAs('user-2');

      const response = await otherAgent.get(PREFERENCES_PATH).expect(200);

      expect(response.text).toBe('null');
    });
  });

  describe('PATCH', () => {
    it('answers 401 without a session and stores nothing', async () => {
      const response = await request(testApp.app.getHttpServer())
        .patch(PREFERENCES_PATH)
        .send({ currency: 'USD' })
        .expect(401);

      expect(response.body.message).toBe('Unauthorized');
      expect(await userPreferenceRepository.findByUserId('user-1')).toBeNull();
    });

    it('answers 200 with the full preferences, filling the defaults for a first save', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch(PREFERENCES_PATH).send({ currency: 'USD' }).expect(200);

      expect(response.body).toEqual({ language: 'es', currency: 'USD', timezone: 'America/Lima', extras: {} });
      expect(await userPreferenceRepository.findByUserId('user-1')).toEqual(response.body);
    });

    it('changes only the given fields and keeps the rest', async () => {
      const agent = await testApp.signedInAs('user-1');
      await agent.patch(PREFERENCES_PATH).send({ language: 'en', currency: 'EUR' }).expect(200);

      const response = await agent.patch(PREFERENCES_PATH).send({ timezone: 'Europe/Madrid' }).expect(200);

      expect(response.body).toEqual({ language: 'en', currency: 'EUR', timezone: 'Europe/Madrid', extras: {} });
    });

    it('collapses any extras payload to an empty object', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch(PREFERENCES_PATH).send({ extras: { theme: 'dark' } }).expect(200);

      expect(response.body.extras).toEqual({});
    });

    it('changes only the signed-in user preferences', async () => {
      await userPreferenceRepository.upsert('user-2', { currency: 'COP' });
      const agent = await testApp.signedInAs('user-1');

      await agent.patch(PREFERENCES_PATH).send({ currency: 'USD' }).expect(200);

      expect(await userPreferenceRepository.findByUserId('user-2')).toEqual({
        language: 'es',
        currency: 'COP',
        timezone: 'America/Lima',
        extras: {},
      });
    });

    it('answers 422 with the first issue as "path: message" for an unsupported currency', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch(PREFERENCES_PATH).send({ currency: 'BTC' }).expect(422);

      expect(response.body).toEqual({ message: 'currency: Invalid option: expected one of "PEN"|"USD"|"EUR"|"COP"' });
      expect(await userPreferenceRepository.findByUserId('user-1')).toBeNull();
    });

    it('answers 422 with the apps/web message for a timezone that does not exist', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch(PREFERENCES_PATH).send({ timezone: 'Mars/Olympus' }).expect(422);

      expect(response.body).toEqual({ message: 'timezone: Zona horaria no válida' });
    });

    it('answers 422 for a language without translations', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch(PREFERENCES_PATH).send({ language: 'fr' }).expect(422);

      expect(response.body).toEqual({ message: 'language: Invalid option: expected one of "es"|"en"' });
    });

    it('answers 422 "Invalid body" for an update with no fields', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch(PREFERENCES_PATH).send({}).expect(422);

      expect(response.body).toEqual({ message: 'Invalid body' });
    });

    it('answers 422 "Invalid body" for an unknown field', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch(PREFERENCES_PATH).send({ currency: 'USD', theme: 'dark' }).expect(422);

      expect(response.body).toEqual({ message: 'Invalid body' });
      expect(await userPreferenceRepository.findByUserId('user-1')).toBeNull();
    });
  });
});
