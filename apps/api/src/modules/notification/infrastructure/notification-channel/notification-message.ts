import type { Language } from '../../../user-preference/domain/user-preference';
import type { Notification } from '../../domain/notification/notification';

export type NotificationText = {
  title: string;
  body: string;
};

type MessageTemplate = { title: string; body: string };
type MessageValues = Record<string, string | number>;

const MESSAGE_TEMPLATES: Record<Language, Record<string, MessageTemplate>> = {
  es: {
    'budget.alert': {
      title: 'Te acercas a tu límite en {category}',
      body: 'Llevas {spent} de {limit} ({percent} %).',
    },
    'budget.exceeded': {
      title: 'Te pasaste de tu límite en {category}',
      body: 'Llevas {spent} de {limit} ({percent} %).',
    },
    'list.joined': {
      title: '{member} se unió a {list}',
      body: 'Ya puede ver la lista y, si es editor, agregar sus movimientos.',
    },
    'list.owned': {
      title: 'Ahora eres dueño de {list}',
      body: 'La persona que la creó cerró su cuenta y la lista pasó a ti.',
    },
  },
  en: {
    'budget.alert': {
      title: "You're close to your {category} limit",
      body: "You've spent {spent} of {limit} ({percent}%).",
    },
    'budget.exceeded': {
      title: 'You went over your {category} limit',
      body: "You've spent {spent} of {limit} ({percent}%).",
    },
    'list.joined': {
      title: '{member} joined {list}',
      body: "They can now see the list and, if they're an editor, add their transactions.",
    },
    'list.owned': {
      title: 'You now own {list}',
      body: 'The person who created it closed their account and the list passed to you.',
    },
  },
};

const CURRENCY_SYMBOLS: Record<string, string> = { PEN: 'S/', USD: '$', EUR: '€', COP: '$COP' };
const MONEY_NUMBER_LOCALE = 'es-PE';
const PERCENT = 100;
const PLACEHOLDER = /\{(\w+)\}/g;

function formatMoney(value: number, currencySymbol: string): string {
  const digits = Math.abs(value).toLocaleString(MONEY_NUMBER_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currencySymbol} ${digits}`;
}

function budgetValues(data: Record<string, unknown>): MessageValues {
  const currency = String(data.currency);
  const currencySymbol = Object.hasOwn(CURRENCY_SYMBOLS, currency) ? CURRENCY_SYMBOLS[currency] : currency;
  const spent = Number(data.spent);
  const limit = Number(data.limit);
  return {
    category: String(data.categoryName),
    spent: formatMoney(spent, currencySymbol),
    limit: formatMoney(limit, currencySymbol),
    percent: Math.round((spent / limit) * PERCENT),
  };
}

function messageValues({ type, data }: Pick<Notification, 'type' | 'data'>): MessageValues {
  switch (type) {
    case 'budget.alert':
    case 'budget.exceeded':
      return budgetValues(data);
    case 'list.joined':
      return { list: String(data.listName), member: String(data.memberName) };
    case 'list.owned':
      return { list: String(data.listName) };
    default:
      return {};
  }
}

function fillPlaceholders(template: string, values: MessageValues): string {
  return template.replace(PLACEHOLDER, (placeholder, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : placeholder));
}

export function notificationMessage(language: Language, notification: Pick<Notification, 'type' | 'data'>): NotificationText | null {
  const templates = MESSAGE_TEMPLATES[language];
  if (!Object.hasOwn(templates, notification.type)) {
    return null;
  }

  const template = templates[notification.type];
  const values = messageValues(notification);
  return { title: fillPlaceholders(template.title, values), body: fillPlaceholders(template.body, values) };
}
