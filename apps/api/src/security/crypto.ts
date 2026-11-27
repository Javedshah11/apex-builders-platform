import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
  timingSafeEqual,
} from 'node:crypto';
import { generateSecret, generateURI, verify } from 'otplib';
export { generateSecret, generateURI };
export function seal(value: string, key: string, purpose: string) {
  if (!/^[a-f0-9]{64}$/i.test(key)) throw new Error('Security key unavailable');
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  cipher.setAAD(Buffer.from(purpose));
  const bytes = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [
    'v1',
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    bytes.toString('base64url'),
  ].join('.');
}
export function unseal(value: string, key: string, purpose: string) {
  const [version, iv, tag, bytes] = value.split('.');
  if (version !== 'v1' || !iv || !tag || !bytes || !/^[a-f0-9]{64}$/i.test(key))
    throw new Error('Protected value unavailable');
  const cipher = createDecipheriv(
    'aes-256-gcm',
    Buffer.from(key, 'hex'),
    Buffer.from(iv, 'base64url'),
  );
  cipher.setAAD(Buffer.from(purpose));
  cipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    cipher.update(Buffer.from(bytes, 'base64url')),
    cipher.final(),
  ]).toString('utf8');
}
export function tokenHash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
export function safeHashMatch(value: string, hash: string) {
  const a = Buffer.from(tokenHash(value), 'hex'),
    b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
export function recoveryCodes() {
  return Array.from({ length: 10 }, () => randomBytes(16).toString('hex'));
}
export async function checkTotp(
  secret: string,
  token: string,
  lastStep: number | null,
): Promise<{ valid: false } | { valid: true; timeStep: number }> {
  try {
    const result = await verify({
      secret,
      token,
      strategy: 'totp',
      epochTolerance: 30,
      afterTimeStep: lastStep ?? undefined,
    });
    return result.valid && 'timeStep' in result
      ? { valid: true, timeStep: result.timeStep }
      : { valid: false };
  } catch {
    return { valid: false };
  }
}
