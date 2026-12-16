import {
  appAddressParams,
  appKeyOf,
  choreoUrlSearch,
  readAppAddress,
  runningChoreoOf,
  syncChoreoUrl,
  takeSessionToken,
  tokenFor,
} from './app-address';

const HUB = { scenarioGuid: 'a62b9d1c', scenarioCustomId: 'main' };
const BROWSE = { scenarioGuid: '16d300c6', scenarioCustomId: 'pick-recording' };

describe('readAppAddress', () => {
  it('reads repository, app and choreo refs', () => {
    expect(readAppAddress('?repo=2449&app=reviews&choreo=pick-recording')).toEqual({
      repositoryId: 2449,
      app: 'reviews',
      choreo: 'pick-recording',
    });
    expect(readAppAddress('?repo=2449&app=ac02fa45-5f51&resetSession=1')).toEqual({
      repositoryId: 2449,
      app: 'ac02fa45-5f51',
      resetSession: true,
    });
  });

  it('names no app without both a repository number and an app ref', () => {
    expect(readAppAddress('')).toBeNull();
    expect(readAppAddress('?app=reviews')).toBeNull();
    expect(readAppAddress('?repo=abc&app=reviews')).toBeNull();
    expect(readAppAddress('?repo=0&app=reviews')).toBeNull();
    expect(readAppAddress('?repo=2449&app=%20')).toBeNull();
    // The 0.194.0 names are no longer read.
    expect(readAppAddress('?repositoryId=2449&appGuid=x&choreoScenarioGuid=y')).toBeNull();
  });

  it('writes an address as query parameters', () => {
    expect(appAddressParams({ repositoryId: 7, app: 'g-1' })).toEqual({ repo: '7', app: 'g-1' });
    expect(appAddressParams({ repositoryId: 7, app: 'g-1', choreo: 'c' })).toEqual({ repo: '7', app: 'g-1', choreo: 'c' });
  });
});

describe('the session token', () => {
  it('leaves the URL, and the rest of the query stays', () => {
    expect(takeSessionToken('?repo=2449&app=reviews&sessionToken=t-1&choreo=main')).toEqual({
      token: 't-1',
      search: '?repo=2449&app=reviews&choreo=main',
    });
    expect(takeSessionToken('?sessionToken=t-1')).toEqual({ token: 't-1', search: '' });
    expect(takeSessionToken('?repo=2449')).toEqual({ token: null, search: '?repo=2449' });
  });

  it('is kept for the app it came with, whatever choreo the URL names', () => {
    expect(appKeyOf('?repo=2449&app=reviews&choreo=main')).toBe('2449/reviews');
    expect(appKeyOf('?demo')).toBe('');
    const stored = { token: 't-1', appKey: '2449/reviews' };
    expect(tokenFor(stored, '?repo=2449&app=reviews&choreo=play-recording')).toBe('t-1');
    expect(tokenFor(stored, '?repo=2449&app=recordings')).toBeNull();
    expect(tokenFor(stored, '')).toBeNull();
    // A token handed over without an app (run-choreo) stays with a URL that names none.
    expect(tokenFor({ token: 't-2', appKey: '' }, '?view=analysis')).toBe('t-2');
    expect(tokenFor(null, '?repo=2449&app=reviews')).toBeNull();
  });
});

describe('the running choreo on the URL', () => {
  it('names the stack’s last frame, by customId, else by guid', () => {
    expect(runningChoreoOf([HUB, BROWSE])).toBe('pick-recording');
    expect(runningChoreoOf([HUB, { scenarioGuid: 'no-custom-id' }])).toBe('no-custom-id');
    expect(runningChoreoOf([])).toBeUndefined();
  });

  it('rewrites `choreo=` only for an app address that names another choreo', () => {
    expect(choreoUrlSearch([HUB, BROWSE], '?repo=2449&app=reviews&choreo=a62b9d1c')).toBe(
      '?repo=2449&app=reviews&choreo=pick-recording',
    );
    expect(choreoUrlSearch([HUB, BROWSE], '?repo=2449&app=reviews')).toBe('?repo=2449&app=reviews&choreo=pick-recording');
    expect(choreoUrlSearch([HUB, BROWSE], '?repo=2449&app=reviews&choreo=pick-recording')).toBeNull();
    expect(choreoUrlSearch([HUB, BROWSE], '?demo')).toBeNull();
  });

  it('replaces the address in place, keeping path and hash', () => {
    const history = { state: { kept: true }, replaceState: vi.fn() };
    const location = { pathname: '/group-discussion/', search: '?repo=2449&app=reviews&choreo=main', hash: '#t' };
    expect(syncChoreoUrl([HUB, BROWSE], location, history)).toBe(true);
    expect(history.replaceState).toHaveBeenCalledWith(
      { kept: true },
      '',
      '/group-discussion/?repo=2449&app=reviews&choreo=pick-recording#t',
    );
    expect(syncChoreoUrl([HUB], location, history)).toBe(false);
  });
});
