import { statusStateOf, type StatusInputs } from './status-state';

const base: StatusInputs = {
  recorded: false,
  live: false,
  error: false,
  working: false,
  inHub: false,
  hasContent: false,
};

describe('statusStateOf', () => {
  it('shows a recording without a session as a demo', () => {
    expect(statusStateOf({ ...base, recorded: true, hasContent: true })).toBe('demo');
  });

  it('never shows the hub session’s recording as a demo', () => {
    const hub = { ...base, recorded: true, live: true, inHub: true, hasContent: true };
    expect(statusStateOf(hub)).toBe('ready');
    expect(statusStateOf({ ...hub, working: true })).toBe('thinking');
    expect(statusStateOf({ ...hub, error: true })).toBe('error');
  });

  it('says what a session without a recording does', () => {
    expect(statusStateOf(base)).toBe('idle');
    expect(statusStateOf({ ...base, hasContent: true })).toBe('ready');
    expect(statusStateOf({ ...base, working: true })).toBe('thinking');
    expect(statusStateOf({ ...base, inHub: true, live: true })).toBe('ready');
  });
});
