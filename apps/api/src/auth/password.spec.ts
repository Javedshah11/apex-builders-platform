import {
  hashPassword,
  verifyPassword,
  strongPassword,
  csrfForToken,
  digest,
  matchesDigest,
  opaqueToken,
  rolePolicy,
} from './password.js';
describe('staff security primitives', () => {
  it('rejects short, repetitive, whitespace and oversized UTF-8 passwords', () => {
    for (const value of [
      'short',
      'a'.repeat(20),
      ' '.repeat(20),
      '🔒'.repeat(19),
    ])
      expect(strongPassword(value)).toBe(false);
  });
  it('salts password hashes and verifies only the right password', async () => {
    const password = 'An original strong staff passphrase 2026!';
    const first = await hashPassword(password),
      second = await hashPassword(password);
    expect(first).not.toBe(second);
    expect(first).not.toContain(password);
    expect(await verifyPassword(password, first)).toBe(true);
    expect(await verifyPassword('wrong password', first)).toBe(false);
    expect(await verifyPassword('x'.repeat(73), first)).toBe(false);
  });
  it('binds CSRF values to opaque credentials without exposing them', () => {
    const token = opaqueToken(),
      csrf = csrfForToken(token);
    expect(token).toHaveLength(64);
    expect(csrf).not.toBe(token);
    expect(matchesDigest(csrf, digest(csrf))).toBe(true);
    expect(matchesDigest(csrfForToken(opaqueToken()), digest(csrf))).toBe(
      false,
    );
  });
  it('grants security settings and role assignments only to Super Admin', () => {
    for (const role of ['ADMIN', 'PROJECT_MANAGER', 'SALES_AGENT'] as const) {
      expect(rolePolicy[role]).not.toContain('settings:write');
      expect(rolePolicy[role]).not.toContain('staff:roles');
    }
    expect(rolePolicy.PROJECT_MANAGER).toEqual([
      'admin:access',
      'property:read',
      'property:write',
      'crm:read',
      'crm:appointments',
    ]);
    expect(rolePolicy.SALES_AGENT).toEqual([
      'admin:access',
      'inventory:read',
      'crm:read',
      'crm:write',
      'crm:appointments',
    ]);
  });
});
