// Resolves the domain used to allocate forwarding addresses (e.g. "in.zentlet.app").
export abstract class InboundMailbox {
  abstract domain(): string | null;
}
