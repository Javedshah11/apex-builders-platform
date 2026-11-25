import bcrypt from 'bcryptjs';
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { PoolClient } from 'pg';

export const roles = [
  'SUPER_ADMIN',
  'ADMIN',
  'PROJECT_MANAGER',
  'SALES_AGENT',
] as const;
export type StaffRole = (typeof roles)[number];
export const rolePolicy: Record<StaffRole, readonly string[]> = {
  SUPER_ADMIN: [
    'admin:access',
    'staff:read',
    'staff:create',
    'staff:update',
    'staff:disable',
    'staff:roles',
    'sessions:revoke',
    'audit:read',
    'settings:read',
    'settings:write',
    'property:read',
    'property:write',
    'property:publish',
    'property:assign',
    'crm:read',
    'crm:write',
    'crm:assign',
    'crm:appointments',
    'crm:reports',
    'crm:configure',
  ],
  ADMIN: [
    'admin:access',
    'staff:read',
    'staff:create',
    'staff:update',
    'staff:disable',
    'sessions:revoke',
    'audit:read',
    'settings:read',
    'property:read',
    'property:write',
    'property:publish',
    'property:assign',
    'crm:read',
    'crm:write',
    'crm:assign',
    'crm:appointments',
    'crm:reports',
    'crm:configure',
  ],
  PROJECT_MANAGER: [
    'admin:access',
    'property:read',
    'property:write',
    'crm:read',
    'crm:appointments',
  ],
  SALES_AGENT: [
    'admin:access',
    'inventory:read',
    'crm:read',
    'crm:write',
    'crm:appointments',
  ],
};
export const staffLock = 783401;
export function strongPassword(password: string): boolean {
  return (
    Array.from(password).length >= 15 &&
    new Set(Array.from(password)).size >= 5 &&
    Buffer.byteLength(password, 'utf8') <= 72 &&
    /\S/.test(password) &&
    !['passwordpassword', '123456789012345', 'abcdefghijklmnop'].includes(
      password.toLowerCase(),
    )
  );
}
export async function hashPassword(password: string): Promise<string> {
  if (!strongPassword(password))
    throw new Error(
      'Password must contain at least 15 characters and at most 72 UTF-8 bytes; choose a unique passphrase.',
    );
  return bcrypt.hash(password, 12);
}
export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  if (Buffer.byteLength(password, 'utf8') > 72) return false;
  return bcrypt.compare(password, hash);
}
export function opaqueToken(): string {
  return randomBytes(32).toString('hex');
}
export function csrfForToken(token: string): string {
  return createHmac('sha256', token).update('apex-staff-csrf-v1').digest('hex');
}
export function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
export function matchesDigest(value: string, hash: string): boolean {
  const a = Buffer.from(digest(value), 'hex'),
    b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

// Caller must hold a transaction; this lock also serializes staff-role changes.
export async function bootstrapInitial(
  client: PoolClient,
  username: string,
  password: string,
): Promise<string> {
  const hash = await hashPassword(password);
  if (!/^[a-z][a-z0-9_.-]{2,63}$/.test(username))
    throw new Error(
      'Username must be 3–64 lowercase letters, digits, dots, underscores or hyphens, starting with a letter.',
    );
  await client.query('SELECT pg_advisory_xact_lock($1)', [staffLock]);
  const existing = await client.query(
    'SELECT 1 FROM apex.admin_bootstrap UNION ALL SELECT 1 FROM apex.staff LIMIT 1',
  );
  if (existing.rowCount)
    throw new Error('Initial Super Admin bootstrap is no longer available.');
  const row = await client.query(
    `INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,$1,$2,'SUPER_ADMIN') RETURNING id`,
    [username, hash],
  );
  const id = row.rows[0].id as string;
  await client.query(
    "INSERT INTO apex.admin_bootstrap(key,staff_id) VALUES('initial-super-admin',$1)",
    [id],
  );
  await client.query(
    "INSERT INTO apex.security_audit(actor_id,subject_id,event) VALUES($1,$1,'bootstrap.completed')",
    [id],
  );
  return id;
}
