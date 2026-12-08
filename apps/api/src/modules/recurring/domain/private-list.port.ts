export abstract class PrivateListPort {
  abstract idFor(userId: string): Promise<string>;
}
