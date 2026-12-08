import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildInboxHttpTestApp, type InboxHttpTestApp, seedPendingInboxTransaction } from './inbox-http-test-app';

const USER = 'user-1';
const OTHER_USER = 'user-2';
const acceptBody = { description: 'Almuerzo', amount: 14.5, type: 'expense', categoryId: 'food', transactionDate: '2026-09-24' };

describe('InboxController', () => {
  let testApp: InboxHttpTestApp;

  beforeEach(async () => {
    testApp = await buildInboxHttpTestApp();
    testApp.inboxTransactions.seedCategory(USER, { id: 'food', name: 'Comida', icon: 'cart', color: '#000' });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET /api/inbox', () => {
    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).get('/api/inbox').expect(401);
    });

    it('lists only the signed-in user\'s pending candidates in apps/web\'s shape', async () => {
      const id = await seedPendingInboxTransaction(testApp.inboxTransactions);
      await seedPendingInboxTransaction(testApp.inboxTransactions, { userId: OTHER_USER });
      const agent = await testApp.signedInAs(USER);

      const response = await agent.get('/api/inbox').expect(200);

      expect(response.body).toEqual([
        {
          id,
          bank: null,
          senderAddress: 'alerts@shop.pe',
          subject: 'Consumo',
          isVerified: false,
          isNewSender: true,
          isLearned: false,
          type: 'expense',
          amount: 14.5,
          currency: 'PEN',
          merchant: 'IKF A53',
          description: 'IKF A53',
          categoryId: null,
          transactionDate: '2026-09-24',
          cardLast4: null,
          duplicateOfId: null,
          receivedAt: '2026-09-25T04:55:00.000Z',
        },
      ]);
    });
  });

  describe('GET /api/inbox/connection', () => {
    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).get('/api/inbox/connection').expect(401);
    });

    it('describes an unconnected inbox', async () => {
      const agent = await testApp.signedInAs(USER);

      const response = await agent.get('/api/inbox/connection').expect(200);

      expect(response.body).toEqual({
        isAvailable: true,
        address: null,
        verificationCode: null,
        verificationUrl: null,
        lastReceivedAt: null,
        senders: [],
        gmail: { isAvailable: true, email: null, status: null },
      });
    });
  });

  describe('POST /api/inbox/connection', () => {
    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).post('/api/inbox/connection').expect(401);
    });

    it('allocates a forwarding address and answers 201 with the connection', async () => {
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post('/api/inbox/connection').expect(201);

      expect(response.body).toMatchObject({ isAvailable: true, address: expect.stringMatching(/@in\.zentlet\.test$/) });
      expect(await testApp.emailInboxes.findByUser(USER)).not.toBeNull();
    });

    it('answers 503 when email import is not configured', async () => {
      await testApp.app.close();
      testApp = await buildInboxHttpTestApp({ inboundEmailDomain: null });
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post('/api/inbox/connection').expect(503);

      expect(response.body).toEqual({ message: 'Email import is not configured' });
    });
  });

  describe('POST /api/inbox/senders', () => {
    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).post('/api/inbox/senders').send({ address: 'alerts@bank.pe' }).expect(401);
    });

    it('trusts the sender and answers 201 with it', async () => {
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post('/api/inbox/senders').send({ address: 'Alerts@Bank.pe' }).expect(201);

      expect(response.body).toEqual({ id: expect.any(String), address: 'alerts@bank.pe', status: 'trusted', origin: 'manual', acceptedCount: 0 });
    });

    it('answers 422 with the first issue for an invalid body', async () => {
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post('/api/inbox/senders').send({ address: 'ab' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^address: /) });
    });

    it('answers 422 "Invalid sender" for an address that is not a sender pattern', async () => {
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post('/api/inbox/senders').send({ address: 'not a sender' }).expect(422);

      expect(response.body).toEqual({ message: 'Invalid sender' });
    });
  });

  describe('DELETE /api/inbox/senders/:id', () => {
    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).delete('/api/inbox/senders/any').expect(401);
    });

    it('removes the user\'s own sender with 204', async () => {
      const sender = await testApp.inboxSenders.trust(USER, 'alerts@bank.pe');
      const agent = await testApp.signedInAs(USER);

      await agent.delete(`/api/inbox/senders/${sender.id}`).expect(204);

      expect(await testApp.inboxSenders.findAll(USER)).toEqual([]);
    });

    it('answers 404 for another user\'s sender and keeps it', async () => {
      const sender = await testApp.inboxSenders.trust(OTHER_USER, 'alerts@bank.pe');
      const agent = await testApp.signedInAs(USER);

      const response = await agent.delete(`/api/inbox/senders/${sender.id}`).expect(404);

      expect(response.body).toEqual({ message: 'Sender not found' });
      expect(await testApp.inboxSenders.findAll(OTHER_USER)).toHaveLength(1);
    });
  });

  describe('POST /api/inbox/:id/accept', () => {
    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).post('/api/inbox/any/accept').send(acceptBody).expect(401);
    });

    it('records the transaction and answers 201 with it in apps/web\'s transaction shape', async () => {
      const id = await seedPendingInboxTransaction(testApp.inboxTransactions);
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post(`/api/inbox/${id}/accept`).send(acceptBody).expect(201);

      expect(response.body).toEqual({
        id,
        description: 'Almuerzo',
        amount: 14.5,
        type: 'expense',
        categoryId: 'food',
        transactionDate: '2026-09-24',
        reference: '576278',
        recurringTransactionId: null,
        listId: `private-list-${USER}`,
      });
      expect(testApp.inboxTransactions.findById(id)).toMatchObject({ status: 'accepted', transactionId: id });
    });

    it('answers 422 with the first issue for an invalid body', async () => {
      const id = await seedPendingInboxTransaction(testApp.inboxTransactions);
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post(`/api/inbox/${id}/accept`).send({ ...acceptBody, amount: -1 }).expect(422);

      expect(response.body).toEqual({ message: 'amount: El monto debe ser mayor a 0' });
    });

    it('answers 422 for a transaction date that is not an ISO date', async () => {
      const id = await seedPendingInboxTransaction(testApp.inboxTransactions);
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post(`/api/inbox/${id}/accept`).send({ ...acceptBody, transactionDate: '24/09/2026' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^transactionDate: /) });
    });

    it('answers 404 "Inbox item not found" for another user\'s candidate and records nothing', async () => {
      const id = await seedPendingInboxTransaction(testApp.inboxTransactions, { userId: OTHER_USER });
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post(`/api/inbox/${id}/accept`).send(acceptBody).expect(404);

      expect(response.body).toEqual({ message: 'Inbox item not found' });
      expect(testApp.inboxLedger.recordedFor(USER)).toEqual([]);
      expect(await testApp.inboxTransactions.findPendingOwned(OTHER_USER, id)).not.toBeNull();
    });

    it('answers 422 "Category not found" for a category the user does not own', async () => {
      const id = await seedPendingInboxTransaction(testApp.inboxTransactions);
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post(`/api/inbox/${id}/accept`).send({ ...acceptBody, categoryId: 'someone-elses' }).expect(422);

      expect(response.body).toEqual({ message: 'Category not found' });
    });
  });

  describe('POST /api/inbox/:id/dismiss', () => {
    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).post('/api/inbox/any/dismiss').expect(401);
    });

    it('dismisses the user\'s own candidate with 204', async () => {
      const id = await seedPendingInboxTransaction(testApp.inboxTransactions);
      const agent = await testApp.signedInAs(USER);

      await agent.post(`/api/inbox/${id}/dismiss`).expect(204);

      expect(testApp.inboxTransactions.findById(id)).toMatchObject({ status: 'dismissed' });
    });

    it('answers 404 for another user\'s candidate and leaves it pending', async () => {
      const id = await seedPendingInboxTransaction(testApp.inboxTransactions, { userId: OTHER_USER });
      const agent = await testApp.signedInAs(USER);

      const response = await agent.post(`/api/inbox/${id}/dismiss`).expect(404);

      expect(response.body).toEqual({ message: 'Inbox item not found' });
      expect(await testApp.inboxTransactions.findPendingOwned(OTHER_USER, id)).not.toBeNull();
    });
  });

  describe('DELETE /api/inbox/gmail', () => {
    it('answers 401 without a session', async () => {
      await request(testApp.app.getHttpServer()).delete('/api/inbox/gmail').expect(401);
    });

    it('disconnects Gmail and answers with the updated connection', async () => {
      testApp.gmailConnections.seed({
        id: 'connection-1',
        userId: USER,
        email: 'cesar@gmail.com',
        sealedRefreshToken: 'sealed:refresh-1',
        status: 'active',
        historyId: BigInt(900),
        watchExpiresAt: new Date('2026-10-23'),
        lastSyncedAt: null,
      });
      const agent = await testApp.signedInAs(USER);

      const response = await agent.delete('/api/inbox/gmail').expect(200);

      expect(response.body).toMatchObject({ gmail: { isAvailable: true, email: null, status: null } });
      expect(await testApp.gmailConnections.findByUser(USER)).toBeNull();
    });
  });
});
