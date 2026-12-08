import { describe, expect, it } from 'vitest';

import { AiQuota } from '../../../../shared/infrastructure/ai/ai-quota';
import { FakeLogger } from '../../../../shared/infrastructure/logger/fake-logger';
import type { ChatProfile } from '../../domain/chat-profile';
import { fakeAiService, FakeRateLimit } from '../use-cases/handle-incoming-message/handle-incoming-message.fakes';
import { WhatsappMessageInterpreter } from './whatsapp-message-interpreter';
import type { InterpretationRequest } from './whatsapp-message.prompt';

const PROFILE: ChatProfile = { name: 'Ana', language: 'en', currencySymbol: '$', today: '2026-10-15' };
const REQUEST: InterpretationRequest = {
  profile: PROFILE,
  categories: [{ id: 'food', name: 'Comida' }],
  pending: null,
  history: [],
  text: 'lunch 25',
};

function build(outputs: unknown[] = []) {
  const rateLimit = new FakeRateLimit();
  const { ai, generator } = fakeAiService(outputs);
  const interpreter = new WhatsappMessageInterpreter(ai, new AiQuota(rateLimit.asService(), new FakeLogger()));
  return { interpreter, generator, rateLimit };
}

describe('WhatsappMessageInterpreter.interpret', () => {
  it('counts a text message against the shared per-user AI quota and builds the apps/web prompt', async () => {
    const { interpreter, generator, rateLimit } = build([
      { intent: 'summary', movements: [], period: { from: '2026-10-01', to: null }, reply: null },
    ]);

    const result = await interpreter.interpret('user-1', REQUEST, null);

    expect(result).toEqual({
      status: 'interpreted',
      interpretation: { intent: 'summary', movements: [], period: { from: '2026-10-01', to: undefined }, reply: null },
    });
    expect(rateLimit.hits).toEqual([{ key: 'ai:user-1', limit: 30, windowMs: 60_000 }]);
    const prompt = generator?.requests[0].prompt ?? '';
    expect(prompt).toContain('Hoy es 2026-10-15. Moneda del usuario: $. Idioma del usuario: en.');
    expect(prompt).toContain('- food: Comida');
    expect(prompt).toContain('Movimiento pendiente (se le preguntó un dato que faltaba):\nNinguno.');
    expect(prompt).toContain('Conversación reciente:\nSin mensajes previos.');
    expect(prompt).toContain('<mensaje>\nlunch 25\n</mensaje>');
    expect(generator?.requests[0].file).toBeUndefined();
  });

  it('is limited without calling the AI when the quota is exhausted', async () => {
    const { interpreter, generator, rateLimit } = build([{ intent: 'help', movements: [], period: null, reply: null }]);
    rateLimit.exhaust('ai:user-1');

    expect(await interpreter.interpret('user-1', REQUEST, null)).toEqual({ status: 'limited' });
    expect(generator?.calls).toBe(0);
  });

  it('fails when the AI fails', async () => {
    const { interpreter } = build([]);

    expect(await interpreter.interpret('user-1', REQUEST, null)).toEqual({ status: 'failed' });
  });
});
