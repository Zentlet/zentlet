import { describe, expect, it } from 'vitest';

import { parseCommand } from './commands.rules';

describe('parseCommand', () => {
  it('recognizes the link code with or without dash and in any case', () => {
    expect(parseCommand('vincular K7P2-9QXM')).toEqual({ kind: 'link', code: 'k7p2-9qxm' });
    expect(parseCommand('  Link k7p29qxm ')).toEqual({ kind: 'link', code: 'k7p29qxm' });
  });

  it('recognizes single-word commands in Spanish and English, ignoring accents and punctuation', () => {
    expect(parseCommand('Desvincular')).toEqual({ kind: 'unlink' });
    expect(parseCommand('¡Cancelar!')).toEqual({ kind: 'cancel' });
    expect(parseCommand('Olvídalo')).toEqual({ kind: 'cancel' });
    expect(parseCommand('undo')).toEqual({ kind: 'undo' });
    expect(parseCommand('borra eso')).toEqual({ kind: 'undo' });
    expect(parseCommand('ayuda')).toEqual({ kind: 'help' });
    expect(parseCommand('¿?')).toEqual({ kind: 'help' });
  });

  it('a normal message is not a command even when it contains the word', () => {
    expect(parseCommand('cancelar la suscripción de netflix 45')).toBeNull();
    expect(parseCommand('almuerzo 25')).toBeNull();
    expect(parseCommand('vincular')).toBeNull();
  });
});
