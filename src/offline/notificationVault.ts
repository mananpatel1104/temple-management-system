// A single explicitly downloaded snapshot, encrypted with a user-entered
// passphrase. Neither the passphrase nor its derived key is persisted.
export const NOTIFICATION_VAULT_KEY = 'ssm.notifications.vault.v1';
export const SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const ITERATIONS = 600_000;
const enc = new TextEncoder();

export interface NotificationEnvelope {
  version: 1;
  scope: string;
  expiresAt: number;
  salt: number[];
  iv: number[];
  ciphertext: number[];
}

export async function notificationScope(memberId: string, credential: string, editor: boolean): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify([editor ? 'editor' : 'devotee', memberId, credential])));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function aad(scope: string, expiresAt: number): Uint8Array<ArrayBuffer> {
  return enc.encode(JSON.stringify([1, scope, expiresAt]));
}

export async function encryptSnapshot<T>(
  data: T, passphrase: string, scope: string, sessionExpiresAt = Infinity, now = Date.now(),
): Promise<NotificationEnvelope> {
  if (passphrase.length < 12 || passphrase.length > 256) throw new Error('Passphrase must be 12–256 characters.');
  const expiresAt = Math.min(now + SNAPSHOT_MAX_AGE_MS, sessionExpiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) throw new Error('Session expired.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(scope, expiresAt) },
    key, enc.encode(JSON.stringify(data)));
  return { version: 1, scope, expiresAt, salt: Array.from(salt), iv: Array.from(iv), ciphertext: Array.from(new Uint8Array(ciphertext)) };
}

function isBytes(value: unknown, min: number, max: number): value is number[] {
  return Array.isArray(value) && value.length >= min && value.length <= max &&
    value.every(n => Number.isInteger(n) && n >= 0 && n <= 255);
}

export async function decryptSnapshot<T>(
  envelope: NotificationEnvelope, passphrase: string, scope: string, now = Date.now(),
): Promise<T> {
  if (!envelope || envelope.version !== 1 || envelope.scope !== scope ||
      !Number.isFinite(envelope.expiresAt) || envelope.expiresAt <= now ||
      envelope.expiresAt > now + SNAPSHOT_MAX_AGE_MS ||
      !isBytes(envelope.salt, 16, 16) || !isBytes(envelope.iv, 12, 12) ||
      !isBytes(envelope.ciphertext, 16, 2_000_000) || passphrase.length < 12 || passphrase.length > 256) {
    throw new Error('Snapshot unavailable.');
  }
  const key = await deriveKey(passphrase, new Uint8Array(envelope.salt));
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(envelope.iv),
    additionalData: aad(scope, envelope.expiresAt) }, key, new Uint8Array(envelope.ciphertext));
  return JSON.parse(new TextDecoder().decode(plaintext)) as T;
}

export function loadNotificationVault(): NotificationEnvelope | null {
  try {
    const raw = localStorage.getItem(NOTIFICATION_VAULT_KEY);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as NotificationEnvelope;
    if (!envelope || envelope.version !== 1 || !Number.isFinite(envelope.expiresAt) || envelope.expiresAt <= Date.now()) {
      clearNotificationVault();
      return null;
    }
    return envelope;
  } catch { return null; }
}

export function saveNotificationVault(envelope: NotificationEnvelope): void {
  localStorage.setItem(NOTIFICATION_VAULT_KEY, JSON.stringify(envelope));
}

export function clearNotificationVault(): void {
  try { localStorage.removeItem(NOTIFICATION_VAULT_KEY); } catch { /* Storage unavailable. */ }
}
