export abstract class WhatsappMessageRepository {
  abstract markSeenIfFirstDelivery(id: string): Promise<boolean>;
}
