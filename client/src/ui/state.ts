// Global client state (current user, mode).
import type { PublicUser } from '../../../shared/protocol';

export type BackendMode = 'server' | 'mock';
export const store: { user: PublicUser | null; mode: BackendMode; demo: boolean } = { user: null, mode: 'server', demo: false };

const listeners = new Set<(u: PublicUser | null) => void>();
export function setUser(u: PublicUser | null): void {
  store.user = u;
  for (const f of listeners) f(u);
}
export function onUser(cb: (u: PublicUser | null) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export function me(): PublicUser {
  if (!store.user) throw new Error('Chưa đăng nhập');
  return store.user;
}

/** Today's date string in UTC+7, YYYY-MM-DD (matches server's lastCheckin). */
export function todayVN(offsetDays = 0): string {
  const d = new Date(Date.now() + 7 * 3600_000 + offsetDays * 86400_000);
  return d.toISOString().slice(0, 10);
}
