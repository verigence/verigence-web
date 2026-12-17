/**
 * Reports for the Reviewer (product owner 2026-12-17): Export to Excel, DMS report and
 * Missing documents in the Reviewer's Reports menu, and the two pages let a Reviewer in.
 * Audit Core scopes both to the outlets the Reviewer is mapped to.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');
const read = (path: string) => readFileSync(join(SRC, path), 'utf8');

describe('Reports for the Reviewer', () => {
  const shell = read('layout/AppShell.tsx');

  it('the Reviewer menu has the Reports the Team Lead has, Verified bookings staying under Review', () => {
    expect(shell).toContain("hub('Reports', 'XL', [p2JourneyExportItem, p2DmsReportItem, p2MissingDocumentsItem]),");
  });

  it('the report entries list the Reviewer role', () => {
    for (const item of ['p2JourneyExportItem', 'p2DmsReportItem', 'p2MissingDocumentsItem']) {
      const block = shell.slice(shell.indexOf(`const ${item}: NavItem = {`));
      const roles = block.slice(0, block.indexOf('};'));
      expect(roles, item).toContain("'REVIEWER'");
    }
  });

  it('the pages let a Reviewer in', () => {
    expect(read('pages/P2JourneyExportPage.tsx')).toContain("new Set(['TL', 'PM', 'EXECUTIVE', 'REVIEWER'])");
    expect(read('pages/P2MissingDocumentsPage.tsx')).toContain("const reviewer = operatingRole === 'REVIEWER';");
  });
});
