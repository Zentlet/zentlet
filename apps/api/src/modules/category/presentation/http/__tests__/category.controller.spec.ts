import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { CreateCategoryUseCase } from '../../../application/use-cases/create-category/create-category.use-case';
import { DeleteCategoryUseCase } from '../../../application/use-cases/delete-category/delete-category.use-case';
import { ListCategoriesUseCase } from '../../../application/use-cases/list-categories/list-categories.use-case';
import { UpdateCategoryUseCase } from '../../../application/use-cases/update-category/update-category.use-case';
import { type Category, MAX_CATEGORIES_PER_USER } from '../../../domain/category';
import { CategoryRepository } from '../../../domain/category.repository';
import { InMemoryCategoryRepository } from '../../../infrastructure/in-memory-category.repository';
import { CategoryController } from '../category.controller';

const NEW_CATEGORY_ID = '5b3c1f8e-2d4a-4c6b-9e7f-1a2b3c4d5e6f';
const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

function storedCategory(overrides: Partial<Category> & Pick<Category, 'id' | 'userId'>): Category {
  return {
    name: 'Rent',
    icon: '🏠',
    color: '#CFE3F7',
    description: null,
    aiSuggestions: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

const groceriesBody = { id: NEW_CATEGORY_ID, name: 'Groceries', icon: '🛒', color: '#CFF0D6' };

describe('CategoryController', () => {
  let testApp: HttpTestApp;
  let repository: InMemoryCategoryRepository;

  beforeEach(async () => {
    repository = new InMemoryCategoryRepository();
    testApp = await buildHttpTestApp({
      controllers: [CategoryController],
      providers: [
        CreateCategoryUseCase,
        ListCategoriesUseCase,
        UpdateCategoryUseCase,
        DeleteCategoryUseCase,
        { provide: CategoryRepository, useValue: repository },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET /api/category', () => {
    it('answers 200 with only the signed-in user categories, newest first, serialized like apps/web', async () => {
      await repository.create(storedCategory({ id: 'older', userId: 'user-1' }));
      await repository.create(
        storedCategory({
          id: 'newer',
          userId: 'user-1',
          name: 'Food',
          description: 'Groceries and restaurants',
          aiSuggestions: [{ icon: '🍔', color: '#FDDCC4' }],
          createdAt: new Date('2026-02-01T00:00:00.000Z'),
          updatedAt: new Date('2026-02-02T00:00:00.000Z'),
        }),
      );
      await repository.create(storedCategory({ id: 'foreign', userId: 'user-2' }));
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get('/api/category').expect(200);

      expect(response.body).toEqual([
        {
          id: 'newer',
          name: 'Food',
          icon: '🏠',
          color: '#CFE3F7',
          description: 'Groceries and restaurants',
          aiSuggestions: [{ icon: '🍔', color: '#FDDCC4' }],
          userId: 'user-1',
          createdAt: '2026-02-01T00:00:00.000Z',
          updatedAt: '2026-02-02T00:00:00.000Z',
        },
        {
          id: 'older',
          name: 'Rent',
          icon: '🏠',
          color: '#CFE3F7',
          description: null,
          aiSuggestions: null,
          userId: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ]);
    });

    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).get('/api/category').expect(401);
    });
  });

  describe('POST /api/category', () => {
    it('answers 201 with the created category', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/category').send({ ...groceriesBody, name: '  Groceries  ' }).expect(201);

      expect(response.body).toEqual({
        id: NEW_CATEGORY_ID,
        name: 'Groceries',
        icon: '🛒',
        color: '#CFF0D6',
        description: null,
        aiSuggestions: null,
        userId: 'user-1',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      expect(await repository.findById(NEW_CATEGORY_ID)).toMatchObject({ userId: 'user-1', name: 'Groceries' });
    });

    it('answers 200 with the existing category when the same user retries the id', async () => {
      const agent = await testApp.signedInAs('user-1');
      const created = await agent.post('/api/category').send(groceriesBody).expect(201);

      const retried = await agent.post('/api/category').send({ ...groceriesBody, name: 'Other' }).expect(200);

      expect(retried.body).toEqual(created.body);
    });

    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).post('/api/category').send(groceriesBody).expect(401);
    });

    it('answers 422 with "path: issue" when a field is invalid', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/category').send({ ...groceriesBody, id: 'not-a-uuid' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^id: /) });
    });

    it('answers 422 "Invalid body" when the body is not an object', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/category').send([groceriesBody]).expect(422);

      expect(response.body).toEqual({ message: 'Invalid body' });
    });

    it('answers 409 when the id belongs to another user', async () => {
      await repository.create(storedCategory({ id: NEW_CATEGORY_ID, userId: 'user-2' }));
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/category').send(groceriesBody).expect(409);

      expect(response.body).toEqual({ message: 'Category id already in use' });
      expect(await repository.findById(NEW_CATEGORY_ID)).toMatchObject({ userId: 'user-2', name: 'Rent' });
    });

    it('answers 422 when the user already owns the maximum number of categories', async () => {
      for (let index = 0; index < MAX_CATEGORIES_PER_USER; index++) {
        await repository.create(storedCategory({ id: `owned-${index}`, userId: 'user-1' }));
      }
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/category').send(groceriesBody).expect(422);

      expect(response.body).toEqual({ message: 'Category limit reached' });
    });
  });

  describe('PATCH /api/category/:id', () => {
    it('answers 200 with the updated category', async () => {
      await repository.create(storedCategory({ id: 'cat-1', userId: 'user-1' }));
      const agent = await testApp.signedInAs('user-1');

      const response = await agent
        .patch('/api/category/cat-1')
        .send({ name: 'Housing', description: 'Rent and utilities' })
        .expect(200);

      expect(response.body).toEqual({
        id: 'cat-1',
        name: 'Housing',
        icon: '🏠',
        color: '#CFE3F7',
        description: 'Rent and utilities',
        aiSuggestions: null,
        userId: 'user-1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: expect.any(String),
      });
    });

    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).patch('/api/category/cat-1').send({ name: 'Housing' }).expect(401);
    });

    it('answers 422 with "path: issue" when a field is invalid', async () => {
      await repository.create(storedCategory({ id: 'cat-1', userId: 'user-1' }));
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch('/api/category/cat-1').send({ color: '' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^color: /) });
    });

    it('answers 404 when the category does not exist', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch('/api/category/missing').send({ name: 'Housing' }).expect(404);

      expect(response.body).toEqual({ message: 'Category not found' });
    });

    it('answers 404 and leaves the category unchanged when it belongs to another user', async () => {
      const foreign = storedCategory({ id: 'cat-1', userId: 'user-2' });
      await repository.create(foreign);
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.patch('/api/category/cat-1').send({ name: 'Hijacked' }).expect(404);

      expect(response.body).toEqual({ message: 'Category not found' });
      expect(await repository.findById('cat-1')).toEqual(foreign);
    });
  });

  describe('DELETE /api/category/:id', () => {
    it('answers 204 with no body and removes the category', async () => {
      await repository.create(storedCategory({ id: 'cat-1', userId: 'user-1' }));
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.delete('/api/category/cat-1').expect(204);

      expect(response.text).toBe('');
      expect(await repository.findById('cat-1')).toBeNull();
    });

    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).delete('/api/category/cat-1').expect(401);
    });

    it('answers 404 when the category does not exist', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.delete('/api/category/missing').expect(404);

      expect(response.body).toEqual({ message: 'Category not found' });
    });

    it('answers 404 and keeps the category when it belongs to another user', async () => {
      const foreign = storedCategory({ id: 'cat-1', userId: 'user-2' });
      await repository.create(foreign);
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.delete('/api/category/cat-1').expect(404);

      expect(response.body).toEqual({ message: 'Category not found' });
      expect(await repository.findById('cat-1')).toEqual(foreign);
    });

    it('answers 409 and keeps the category while transactions still reference it', async () => {
      await repository.create(storedCategory({ id: 'cat-1', userId: 'user-1' }));
      repository.referenceFromTransaction('cat-1');
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.delete('/api/category/cat-1').expect(409);

      expect(response.body).toEqual({ message: 'Category has transactions' });
      expect(await repository.findById('cat-1')).not.toBeNull();
    });
  });
});
