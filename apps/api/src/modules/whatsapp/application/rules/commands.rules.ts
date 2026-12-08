import { normalizeText } from '../entry-parsing/text-folding';

export type Command =
  | { kind: 'link'; code: string }
  | { kind: 'unlink' }
  | { kind: 'cancel' }
  | { kind: 'undo' }
  | { kind: 'help' };

type KeywordCommandKind = Exclude<Command['kind'], 'link'>;

const LINK_COMMAND = /^(?:vincular|conectar|link|connect)\s+([a-z0-9-]{4,20})$/;
const IGNORED_PUNCTUATION = /[!.¡¿]/g;

const KEYWORDS: Record<KeywordCommandKind, string[]> = {
  unlink: ['desvincular', 'desconectar', 'unlink', 'disconnect'],
  cancel: ['cancelar', 'cancela', 'olvidalo', 'cancel', 'nevermind'],
  undo: ['deshacer', 'deshaz', 'borra eso', 'borralo', 'undo'],
  help: ['ayuda', 'help', 'menu', '?'],
};

export function parseCommand(text: string): Command | null {
  const clean = normalizeText(text).replace(IGNORED_PUNCTUATION, '').trim();
  const link = LINK_COMMAND.exec(clean);
  if (link) {
    return { kind: 'link', code: link[1] };
  }
  for (const [kind, words] of Object.entries(KEYWORDS) as [KeywordCommandKind, string[]][]) {
    if (words.includes(clean)) {
      return { kind };
    }
  }
  return null;
}
