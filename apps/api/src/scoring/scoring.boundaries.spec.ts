import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Architecture test: the scoring engine must stay pure. If someone imports a
 * framework, the database or I/O into it, this fails in CI.
 */
const here = dirname(fileURLToPath(import.meta.url));
const FORBIDDEN = /from\s+['"](@nestjs\/|typeorm|pg|node:fs|node:net|node:http|fs|net|http)/;

describe('scoring engine boundaries', () => {
  const sources = readdirSync(here).filter(
    (f) => f.endsWith('.ts') && !f.endsWith('.spec.ts') && !f.endsWith('.test-helpers.ts'),
  );

  it('has source files to check', () => {
    expect(sources).toContain('engine.ts');
  });

  it.each(sources)('%s imports no framework, database or I/O module', (file) => {
    const imports = readFileSync(join(here, file), 'utf8')
      .split('\n')
      .filter((line) => FORBIDDEN.test(line));
    expect(imports).toEqual([]);
  });
});
