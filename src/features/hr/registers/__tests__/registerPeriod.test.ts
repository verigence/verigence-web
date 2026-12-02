import { describe, expect, it } from 'vitest';

import { codeTag, formatDays, periodFor, periodProblem, registerFileName, stepAnchor } from '../registerPeriod';

const custom = { from: '2026-11-03', to: '2026-11-17' };

describe('register periods', () => {
  it('a week runs Monday to Sunday around the chosen day', () => {
    expect(periodFor('week', '2026-11-26', custom)).toEqual({ from: '2026-11-23', to: '2026-11-29' });
    expect(periodFor('week', '2026-11-29', custom)).toEqual({ from: '2026-11-23', to: '2026-11-29' });
  });

  it('a month runs from the first to its last day, February included', () => {
    expect(periodFor('month', '2026-11-26', custom)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodFor('month', '2028-02-10', custom)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('chosen dates are taken as they are', () => {
    expect(periodFor('custom', '2026-12-02', custom)).toBe(custom);
  });

  it('steps a week or a month at a time, across the year end', () => {
    expect(stepAnchor('week', '2026-11-26', -1)).toBe('2026-11-16');
    expect(stepAnchor('month', '2026-12-02', 1)).toBe('2027-01-01');
    expect(stepAnchor('month', '2026-01-31', -1)).toBe('2025-12-01');
  });

  it('refuses a period that starts in the future, runs backwards or is too long', () => {
    const today = '2026-12-02';
    expect(periodProblem({ from: '2026-12-01', to: '2026-12-31' }, today)).toBe('');
    expect(periodProblem({ from: '2026-12-03', to: '2026-12-31' }, today)).toMatch(/future/);
    expect(periodProblem({ from: '2026-11-30', to: '2026-11-01' }, today)).toMatch(/before/);
    expect(periodProblem({ from: '2026-01-01', to: '2026-06-30' }, today)).toMatch(/93 days/);
  });

  it('names the file and colours the codes', () => {
    expect(registerFileName('attendance', custom, 'MAH OD')).toBe('attendance-register-2026-11-03-to-2026-11-17-MAH_OD.xlsx');
    expect(codeTag('P')).toBe('green');
    expect(codeTag('HD/PL')).toBe('magenta');
    expect(codeTag('SW')).toBe('purple');
    expect(codeTag('SS')).toBe('green');
    expect(formatDays(6)).toBe('6');
    expect(formatDays(5.5)).toBe('5.5');
  });
});
