export type ReplyButton = {
  id: string;
  title: string;
};

export type ReplyRow = ReplyButton & {
  description?: string;
};

export type TextReply = { kind: 'text'; text: string };
export type ButtonsReply = { kind: 'buttons'; text: string; buttons: ReplyButton[] };
export type ListReply = { kind: 'list'; text: string; button: string; rows: ReplyRow[] };

export type WhatsappReply = TextReply | ButtonsReply | ListReply;
