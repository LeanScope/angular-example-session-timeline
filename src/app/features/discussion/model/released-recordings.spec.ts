import { formatStart, releasedFromQuery, startOf } from './released-recordings';

describe('releasedFromQuery', () => {
  it('maps the rows in the order the query answers, each once, with their start', () => {
    const data = {
      uxmData: {
        scenarios: [
          { _guid: 'rec-a', title: ' Maren - Stefan ', startTime: { year: 2026, month: 12, day: 1, time: { hour: 14, minute: 22, second: 50 } } },
          { _guid: 'rec-b', title: '', startTime: null },
          { _guid: 'REC-A', title: 'again' },
          { _guid: null, title: 'no guid' },
        ],
      },
    };
    expect(releasedFromQuery(data)).toEqual([
      { guid: 'rec-a', title: 'Maren - Stefan', start: '2026-12-01T14:22:50.000Z' },
      { guid: 'rec-b', title: 'rec-b' },
    ]);
  });

  it('counts anything else as nothing released', () => {
    expect(releasedFromQuery(null)).toEqual([]);
    expect(releasedFromQuery({ uxmData: {} })).toEqual([]);
    expect(releasedFromQuery({ uxmData: { scenarios: 'x' } })).toEqual([]);
  });
});

describe('startOf / formatStart', () => {
  it('reads a LeanScope date as UTC, months from 1', () => {
    expect(startOf({ year: 2026, month: 1, day: 2 })).toBe('2026-01-02T00:00:00.000Z');
    expect(startOf({ year: 2026, month: 0, day: 2 })).toBeUndefined();
    expect(startOf(null)).toBeUndefined();
  });

  it('formats a start for people, nothing without one', () => {
    expect(formatStart('2026-12-01T14:22:50.000Z')).toMatch(/2026/);
    expect(formatStart(undefined)).toBe('');
    expect(formatStart('nonsense')).toBe('');
  });
});
