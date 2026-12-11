import * as fs from 'node:fs';
import * as path from 'node:path';

function collectScreenFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectScreenFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx') && dir.endsWith(`${path.sep}screens`)) {
      results.push(full);
    }
  }
  return results;
}

describe('Architecture Boundary Guard (DEF-004)', () => {
  it('ensures no screen component accesses *Repo directly through getAppContainer()', () => {
    const featuresRoot = path.resolve(__dirname, '../../../src/features');
    const screenFiles = collectScreenFiles(featuresRoot);
    expect(screenFiles.length).toBeGreaterThan(0);

    const violations: Array<{ file: string; match: string }> = [];
    const repoAccessRegex = /\b[a-zA-Z0-9_]*Repo\b/g;

    for (const file of screenFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const matches = content.match(repoAccessRegex) ?? [];
      for (const m of matches) {
        violations.push({
          file: path.relative(featuresRoot, file),
          match: m,
        });
      }
    }

    expect(violations).toEqual([]);
  });
});
