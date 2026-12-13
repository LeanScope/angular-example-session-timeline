import { releasedFromInventory } from './released-recordings';

/** An `inventory` frame as the entry choreo's session sends it first. */
function frame(values: Record<string, unknown>, label = '⏺️ Released recordings') {
  return {
    rows: [
      { facetGuid: 'other', label: 'Something else', values: { note: 'x' } },
      {
        facetGuid: 'facet-released',
        label,
        values,
        schema: {
          properties: {
            availableSessions: {
              items: {
                oneOf: [
                  { const: 'rec-a', title: 'Runde 1 · Session' },
                  { const: 'rec-b', title: ' Runde 3 · Session ' },
                  { const: 'rec-c', title: '' },
                ],
              },
            },
          },
        },
      },
    ],
  };
}

describe('releasedFromInventory', () => {
  it('lists the kept guids in their order, titled by the schema', () => {
    expect(releasedFromInventory(frame({ availableSessions: ['rec-b', 'rec-a', 'rec-c'] }))).toEqual([
      { guid: 'rec-b', title: 'Runde 3 · Session' },
      { guid: 'rec-a', title: 'Runde 1 · Session' },
      // No title: the guid stands in.
      { guid: 'rec-c', title: 'rec-c' },
    ]);
  });

  it('finds the row by its field key, whatever its label', () => {
    expect(releasedFromInventory(frame({ availableSessions: ['rec-b'] }, 'Umbenannt')).map((r) => r.guid)).toEqual([
      'rec-b',
    ]);
  });

  it('counts anything else as nothing released', () => {
    expect(releasedFromInventory(frame({}))).toEqual([]);
    expect(releasedFromInventory(frame({ availableSessions: [] }))).toEqual([]);
    expect(releasedFromInventory(frame({ availableSessions: '["rec-b"]' }))).toEqual([]);
    expect(releasedFromInventory(frame({ availableSessions: ['rec-b', 7] }))).toEqual([]);
    expect(releasedFromInventory({ rows: 'nope' })).toEqual([]);
    expect(releasedFromInventory(null)).toEqual([]);
  });
});
