import type { ChatProfile } from '../../domain/chat-profile';
import type { LedgerSummary, ReadyMovement, WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import type { MovementDraft } from '../../domain/whatsapp-link/whatsapp-link';
import type { WhatsappReply } from '../../domain/whatsapp-reply';
import { cancelChoiceId, categoryChoiceId, undoChoiceId } from '../rules/choice.rules';
import { formatMoney } from '../rules/money.rules';
import type { WhatsappTextKey } from './whatsapp-texts.catalog';
import type { TextValues, Translate } from './whatsapp-texts';

const MAX_LIST_ROWS = 10;
const MAX_ROW_TITLE = 24;
const MAX_TOP_CATEGORIES = 3;
const MS_PER_DAY = 86_400_000;
const NOON = 12;
const UNKNOWN_CATEGORY_NAME = '—';

const DATE_LOCALES: Record<ChatProfile['language'], string> = { es: 'es-PE', en: 'en-US' };

const truncateWithEllipsis = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function parseIsoDateAtLocalNoon(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day, NOON);
}

export function createWhatsappReplies(translate: Translate, profile: ChatProfile, categories: WhatsappCategory[]) {
  const dateLocale = DATE_LOCALES[profile.language];
  const money = (amount: number) => formatMoney(amount, profile.currencySymbol);
  const categoryName = (id: string) => categories.find((category) => category.id === id)?.name ?? UNKNOWN_CATEGORY_NAME;

  const shortDate = (isoDate: string) =>
    new Intl.DateTimeFormat(dateLocale, { day: 'numeric', month: 'short' }).format(parseIsoDateAtLocalNoon(isoDate));

  const dayLabel = (isoDate: string) => {
    const elapsedMs = parseIsoDateAtLocalNoon(profile.today).getTime() - parseIsoDateAtLocalNoon(isoDate).getTime();
    const daysAgo = Math.round(elapsedMs / MS_PER_DAY);
    if (daysAgo === 0) {
      return translate('today');
    }
    if (daysAgo === 1) {
      return translate('yesterday');
    }
    return shortDate(isoDate);
  };

  const text = (key: WhatsappTextKey, values?: TextValues): WhatsappReply => ({ kind: 'text', text: translate(key, values) });

  return {
    text,

    askAmount(draft: MovementDraft): WhatsappReply {
      return {
        kind: 'buttons',
        text: draft.description ? translate('askAmount', { description: draft.description }) : translate('askAmountGeneric'),
        buttons: [{ id: cancelChoiceId(), title: translate('cancelButton') }],
      };
    },

    askCategory(draft: MovementDraft): WhatsappReply {
      if (!categories.length) {
        return text('noCategories');
      }
      const question = translate('askCategory', { description: draft.description ?? '', amount: money(draft.amount ?? 0) });
      const hasMoreThanTheList = categories.length > MAX_LIST_ROWS;
      return {
        kind: 'list',
        text: hasMoreThanTheList ? `${question}\n${translate('askCategoryMore')}` : question,
        button: translate('categoriesButton'),
        rows: categories.slice(0, MAX_LIST_ROWS).map((category) => ({
          id: categoryChoiceId(category.id),
          title: truncateWithEllipsis(category.name, MAX_ROW_TITLE),
        })),
      };
    },

    recorded(movements: ReadyMovement[], movementIds: string[]): WhatsappReply {
      const kind = (movement: ReadyMovement) => translate(movement.type);
      const [first] = movements;
      const body =
        movements.length === 1
          ? translate('recorded', {
              kind: kind(first),
              amount: money(first.amount),
              category: categoryName(first.categoryId),
              date: dayLabel(first.date),
            })
          : translate('recordedMany', {
              count: movements.length,
              lines: movements
                .map((movement) =>
                  translate('recordedLine', {
                    kind: kind(movement),
                    amount: money(movement.amount),
                    category: categoryName(movement.categoryId),
                  }),
                )
                .join('\n'),
            });
      return { kind: 'buttons', text: body, buttons: [{ id: undoChoiceId(movementIds), title: translate('undoButton') }] };
    },

    summary(summary: LedgerSummary, from: string, to: string): WhatsappReply {
      const range = { from: shortDate(from), to: shortDate(to) };
      if (summary.count === 0) {
        return text('summaryEmpty', range);
      }
      const topLines = Object.entries(summary.byCategory)
        .filter(([, totals]) => totals.expense > 0)
        .sort(([, a], [, b]) => b.expense - a.expense)
        .slice(0, MAX_TOP_CATEGORIES)
        .map(([id, totals]) => translate('summaryLine', { category: categoryName(id), amount: money(totals.expense) }));
      const totals = translate('summary', { ...range, expense: money(summary.expenseTotal), income: money(summary.incomeTotal) });
      return { kind: 'text', text: topLines.length ? `${totals}\n\n${translate('summaryTop', { lines: topLines.join('\n') })}` : totals };
    },
  };
}

export type WhatsappReplies = ReturnType<typeof createWhatsappReplies>;
