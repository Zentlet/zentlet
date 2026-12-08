export type IncomingMessageEnvelope = {
  id: string;
  phone: string;
};

export type IncomingTextMessage = IncomingMessageEnvelope & { kind: 'text'; text: string };
export type IncomingChoiceMessage = IncomingMessageEnvelope & { kind: 'choice'; choiceId: string };
export type IncomingAudioMessage = IncomingMessageEnvelope & { kind: 'audio'; mediaId: string };
export type IncomingImageMessage = IncomingMessageEnvelope & { kind: 'image'; mediaId: string; caption: string | null };
export type IncomingUnsupportedMessage = IncomingMessageEnvelope & { kind: 'unsupported' };

export type HandleIncomingMessageInput =
  | IncomingTextMessage
  | IncomingChoiceMessage
  | IncomingAudioMessage
  | IncomingImageMessage
  | IncomingUnsupportedMessage;
