export function uuid(generate?: () => string): string {
  if (generate) return generate();
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  throw new Error('Supply a UUID generator on this runtime');
}
