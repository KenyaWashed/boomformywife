// Small helpers shared by the Worker and the Durable Objects.

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  const h = new Headers(headers);
  h.set('content-type', 'application/json; charset=utf-8');
  h.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { status, headers: h });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) return json({ error: e.message }, e.status);
  console.error('internal error', e);
  return json({ error: 'Máy chủ gặp sự cố, vui lòng thử lại sau.' }, 500);
}

const MAX_BODY = 8 * 1024;
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  if (req.method === 'GET' || req.method === 'HEAD') return {};
  const text = await req.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'Dữ liệu gửi lên quá lớn.');
  if (!text.trim()) return {};
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch { /* fallthrough */ }
  throw new HttpError(400, 'Dữ liệu không hợp lệ.');
}

export function bearer(req: Request): string {
  const h = req.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : '';
}

export function clientIp(req: Request): string {
  return req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
}

// ------------------------------------------------------------------ crypto

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

export function randomId(prefix = '', n = 10): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const b = randomBytes(n);
  let s = prefix;
  for (let i = 0; i < n; i++) s += alphabet[b[i] % alphabet.length];
  return s;
}

export function randomInt(maxExclusive: number): number {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0] % maxExclusive;
}

export async function sha256b64(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return b64url(new Uint8Array(d));
}

export const PBKDF2_ITERATIONS = 100_000;
export async function hashPassword(password: string, saltB64: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(saltB64), iterations: PBKDF2_ITERATIONS },
    key, 256,
  );
  return b64url(new Uint8Array(bits));
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// ------------------------------------------------------------------ time

const VN_OFFSET_MS = 7 * 3600 * 1000;
/** Calendar day (YYYY-MM-DD) in UTC+7. */
export function vnDay(now = Date.now()): string {
  return new Date(now + VN_OFFSET_MS).toISOString().slice(0, 10);
}
export function vnPrevDay(day: string): string {
  const t = Date.parse(day + 'T00:00:00Z') - 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

// ------------------------------------------------------------------ text

/** Remove control characters, collapse whitespace, trim and cut to max chars (code points). */
export function cleanText(input: unknown, max: number): string {
  if (typeof input !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const s = input.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim();
  const cps = Array.from(s);
  return cps.length > max ? cps.slice(0, max).join('') : s;
}

// A tiny word filter: whole-word matches (after stripping diacritics/punctuation) are masked.
const BAD_WORDS = new Set([
  'dm', 'dmm', 'dcm', 'dit', 'du', 'deo', 'lon', 'cac', 'buoi', 'vcl', 'vkl', 'vl', 'clm', 'cmm', 'dmcs', 'ditme', 'duma',
  'fuck', 'fucking', 'fck', 'shit', 'bitch', 'cunt', 'dick', 'asshole',
]);
// Words that are only bad when written with these exact diacritics (avoid masking normal Vietnamese).
const BAD_EXACT = new Set(['địt', 'đụ', 'lồn', 'cặc', 'buồi', 'đéo', 'đĩ', 'đmm', 'đm', 'đcm']);
const AMBIGUOUS_PLAIN = new Set(['du', 'deo', 'lon', 'cac', 'buoi', 'dit']); // plain ascii forms are common words (du lịch, lon nước...)

function stripMarks(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

export function filterProfanity(text: string): string {
  return text.split(' ').map(word => {
    const core = word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (!core) return word;
    const plain = stripMarks(core);
    const bad = BAD_EXACT.has(core) || (BAD_WORDS.has(plain) && !AMBIGUOUS_PLAIN.has(plain));
    return bad ? '*'.repeat(Array.from(word).length) : word;
  }).join(' ');
}

/** Fixed-window counter, in memory. Returns true if allowed. */
export class RateLimiter {
  private m = new Map<string, { n: number; reset: number }>();
  hit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
    if (this.m.size > 5000) for (const [k, v] of this.m) if (v.reset < now) this.m.delete(k);
    const e = this.m.get(key);
    if (!e || e.reset < now) { this.m.set(key, { n: 1, reset: now + windowMs }); return true; }
    e.n++;
    return e.n <= limit;
  }
}
