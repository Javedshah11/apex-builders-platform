import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { readEnvironment } from './environment.mjs';

test('environment parser preserves quoted values and ignores comments', () => {
  const directory = mkdtempSync(join(tmpdir(), 'apex-env-test-'));
  try {
    const file = join(directory, '.env');
    writeFileSync(file, '# comment\nVALUE="a=b # c"\nPORT=4000\n');
    assert.deepEqual(readEnvironment(file), { VALUE: 'a=b # c', PORT: '4000' });
    assert.deepEqual(readEnvironment(join(directory, 'absent')), {});
  } finally {
    assert.equal(dirname(directory), tmpdir());
    assert.ok(basename(directory).startsWith('apex-env-test-'));
    rmSync(directory, { recursive: true });
  }
});
