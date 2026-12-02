import { init, identify, reset, track, captureError, EVENTS } from './analytics';

// Restore module state between tests by re-importing fresh each time
// Since jest caches modules, we reset the module between tests that need
// a clean slate via jest.resetModules() + re-require.

const mockSetItem = jest.fn((_key: string, _value: string) => Promise.resolve());
const mockGetItem = jest.fn((_key: string): Promise<string | null> => Promise.resolve(null));
const mockRemoveItem = jest.fn((_key: string) => Promise.resolve());

jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: (key: string, value: string) => mockSetItem(key, value),
  getItem: (key: string) => mockGetItem(key),
  removeItem: (key: string) => mockRemoveItem(key),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '3.0' } } }));
jest.mock('expo-updates', () => ({ updateId: 'update-42', runtimeVersion: '3.0', channel: 'production' }));

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const bodies = () => (global.fetch as jest.Mock).mock.calls.map((c) => JSON.parse(c[1].body));

beforeEach(() => {
  jest.resetModules();
  mockSetItem.mockClear();
  mockGetItem.mockClear();
  mockRemoveItem.mockClear();
  // Reset env so each test starts clean
  delete process.env.EXPO_PUBLIC_ANALYTICS_KEY;
  delete process.env.EXPO_PUBLIC_ANALYTICS_HOST;
  global.fetch = jest.fn(() => Promise.resolve(new Response(null, { status: 200 })));
});

describe('analytics — disabled mode (no key)', () => {
  it('init without a key leaves analytics disabled', () => {
    const { init: initFn, track: trackFn } = require('./analytics');
    initFn();
    trackFn(EVENTS.APP_OPEN);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('track does not throw and does not fetch when disabled', () => {
    const { init: initFn, track: trackFn } = require('./analytics');
    initFn();
    expect(() => trackFn(EVENTS.PAYWALL_VIEWED, { offline: true })).not.toThrow();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('identify does not throw and does not fetch when disabled', () => {
    const { init: initFn, identify: identifyFn } = require('./analytics');
    initFn();
    expect(() => identifyFn('user-123')).not.toThrow();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('captureError does not throw and does not fetch when disabled', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { init: initFn, captureError: captureErrorFn } = require('./analytics');
    initFn();
    expect(() => captureErrorFn(new Error('boom'), { screen: 'test' })).not.toThrow();
    expect(global.fetch).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('reset does not throw when disabled', () => {
    const { init: initFn, reset: resetFn } = require('./analytics');
    initFn();
    expect(() => resetFn()).not.toThrow();
  });
});

describe('analytics — enabled mode (key set)', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_ANALYTICS_KEY = 'test-api-key';
    // Simulate a stored anon_id so AsyncStorage.getItem returns one
    mockGetItem.mockResolvedValue('stored-anon-id');
  });

  it('events that race at a first launch share one anonymous id', async () => {
    // a new install: nothing stored yet, so the id is made on the first read
    mockGetItem.mockResolvedValue(null);
    const { init: initFn, track: trackFn } = require('./analytics');
    initFn();
    trackFn(EVENTS.APP_OPEN);
    trackFn(EVENTS.WELCOME_VIEWED, {});
    trackFn(EVENTS.WELCOME_CHOICE, { choice: 'sample' });
    await flush();
    const ids = (global.fetch as jest.Mock).mock.calls.map(([, opts]) => JSON.parse(opts.body).properties.distinct_id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(1);
  });

  it('track POSTs to the default PostHog endpoint with correct shape', async () => {
    const { init: initFn, track: trackFn } = require('./analytics');
    initFn();
    trackFn(EVENTS.APP_OPEN);

    // track is fire-and-forget via getOrCreateAnonId (async); flush microtasks
    await flush();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, opts] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://us.i.posthog.com/capture');
    expect(opts.method).toBe('POST');
    const body = JSON.parse(opts.body);
    expect(body.api_key).toBe('test-api-key');
    expect(body.event).toBe(EVENTS.APP_OPEN);
    expect(body.properties).toBeDefined();
  });

  it('track uses a custom host when EXPO_PUBLIC_ANALYTICS_HOST is set', async () => {
    process.env.EXPO_PUBLIC_ANALYTICS_HOST = 'https://my.posthog.io';
    const { init: initFn, track: trackFn } = require('./analytics');
    initFn();
    trackFn(EVENTS.SIGNUP_STARTED);

    await flush();

    const [url] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://my.posthog.io/capture');
  });

  it('track includes extra props in the body', async () => {
    const { init: initFn, track: trackFn } = require('./analytics');
    initFn();
    trackFn(EVENTS.PAYWALL_VIEWED, { offline: true });

    await flush();

    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body.properties.offline).toBe(true);
  });

  it('captureError POSTs an $exception event', async () => {
    const { init: initFn, captureError: captureErrorFn } = require('./analytics');
    initFn();
    captureErrorFn(new Error('kaboom'), { screen: 'reveal' });

    await flush();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body.event).toBe('$exception');
    expect(body.properties.$exception_message).toBe('kaboom');
    expect(body.properties.screen).toBe('reveal');
  });

  it('identify POSTs an $identify event', async () => {
    const { init: initFn, identify: identifyFn } = require('./analytics');
    initFn();
    identifyFn('uid-abc');

    await flush();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body.event).toBe('$identify');
    expect(body.properties.$set.user_id).toBe('uid-abc');
    // the account, joined to the phone's anonymous id: without both PostHog keeps them as two people
    expect(body.properties.distinct_id).toBe('uid-abc');
    expect(typeof body.properties.$anon_distinct_id).toBe('string');
    expect(body.properties.$anon_distinct_id).not.toBe('uid-abc');
  });

  it('fetch errors are swallowed and do not throw', async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network error'));
    const { init: initFn, track: trackFn } = require('./analytics');
    initFn();
    expect(() => trackFn(EVENTS.PAYWALL_VIEWED)).not.toThrow();
    await flush();
    // No unhandled rejection — test passes cleanly
  });
});

describe('analytics — release tags and global errors', () => {
  const original = ErrorUtils.getGlobalHandler();
  beforeEach(() => {
    process.env.EXPO_PUBLIC_ANALYTICS_KEY = 'test-api-key';
    mockGetItem.mockImplementation((key: string) => Promise.resolve(key === '@catchline/anon_id' ? 'stored-anon-id' : null));
  });
  afterEach(() => ErrorUtils.setGlobalHandler(original));

  it('tags every event with the app version, the OTA update and its channel, the iPhone and its iOS', async () => {
    const { init: initFn, track: trackFn } = require('./analytics');
    initFn();
    trackFn(EVENTS.APP_OPEN);
    await flush();
    expect(bodies()[0].properties).toEqual({
      $app_version: '3.0',
      update_id: 'update-42',
      runtime_version: '3.0',
      channel: 'production',
      device: 'mock',
      os: 'mock',
      distinct_id: 'stored-anon-id',
    });
  });

  it('a non-fatal global error is sent as an $exception and still reaches the previous handler', async () => {
    const previous = jest.fn();
    ErrorUtils.setGlobalHandler(previous);
    const { init: initFn } = require('./analytics');
    initFn();
    const err = new Error('timer threw');
    ErrorUtils.getGlobalHandler()(err, false);
    await flush();
    expect(previous).toHaveBeenCalledWith(err, false);
    const [body] = bodies();
    expect(body.event).toBe('$exception');
    expect(body.properties.$exception_message).toBe('timer threw');
    expect(body.properties.fatal).toBe(false);
    expect(body.properties.update_id).toBe('update-42');
  });

  it('a fatal error is saved, not fetched, and sent with its release on the next launch', async () => {
    const previous = jest.fn();
    ErrorUtils.setGlobalHandler(previous);
    const { init: initFn } = require('./analytics');
    initFn();
    ErrorUtils.getGlobalHandler()(new Error('render loop'), true);
    await flush();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(previous).toHaveBeenCalledTimes(1);
    const crashWrite = mockSetItem.mock.calls.find((c) => c[0] === '@catchline/last_crash');
    expect(crashWrite).toBeDefined();
    const saved = crashWrite![1];

    jest.resetModules();
    mockGetItem.mockImplementation((key: string) =>
      Promise.resolve(key === '@catchline/last_crash' ? saved : key === '@catchline/anon_id' ? 'stored-anon-id' : null),
    );
    require('./analytics').init();
    await flush();
    expect(mockRemoveItem).toHaveBeenCalledWith('@catchline/last_crash');
    const [body] = bodies();
    expect(body.event).toBe('$exception');
    expect(body.properties.$exception_message).toBe('render loop');
    expect(body.properties.fatal).toBe(true);
    expect(body.properties.update_id).toBe('update-42');
  });
});

describe('analytics — what is used', () => {
  const load = () => {
    process.env.EXPO_PUBLIC_ANALYTICS_KEY = 'phc_test';
    const a = require('./analytics');
    a.init();
    return a;
  };
  const sent = (event: string) => bodies().filter((b) => b.event === event).map((b) => b.properties);

  it('a screen is sent once, with the one before it and the seconds spent there, and rides on later events', async () => {
    const a = load();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T00:00:00Z'));
    a.screenViewed('(tabs)');
    jest.setSystemTime(new Date('2026-12-01T00:00:04.2Z'));
    a.screenViewed('learn/[id]', 'nEaQ6kp4H8o_003945');
    a.screenViewed('learn/[id]', 'nEaQ6kp4H8o_003945');
    a.track(EVENTS.LEARN_OPENED, { lift: 'nEaQ6kp4H8o_003945' });
    jest.useRealTimers();
    await flush();
    const screens = sent('screen_viewed');
    expect(screens).toHaveLength(2);
    expect(screens[0]).toMatchObject({ screen: '(tabs)' });
    expect(screens[0].prev).toBeUndefined();
    expect(screens[1]).toMatchObject({ screen: 'learn/[id]', item: 'nEaQ6kp4H8o_003945', prev: '(tabs)', prev_seconds: 4.2 });
    expect(sent('learn_opened')[0]).toMatchObject({ screen: 'learn/[id]' });
  });

  it('the blank moment before the router has a route is not a screen and does not reset the one that is up', async () => {
    const a = load();
    a.screenViewed('');
    a.screenViewed('(tabs)');
    a.screenViewed('');
    a.screenViewed('(tabs)');
    await flush();
    const screens = sent('screen_viewed');
    expect(screens).toHaveLength(1);
    expect(screens[0]).toMatchObject({ screen: '(tabs)' });
    expect(screens[0].prev).toBeUndefined();
  });

  it('a tap carries the control and never a lifter\'s lift id; a control with no id is not sent', async () => {
    const a = load();
    a.tapped('lift-0b8f6f0e-3c1d-4b7a-9a52-1f2e3d4c5b6a');
    a.tapped('learn-kind-snatch', true);
    a.tapped(undefined);
    await flush();
    expect(sent('tapped').map((p) => [p.id, p.long])).toEqual([['lift-*', undefined], ['learn-kind-snatch', true]]);
  });

  it('a field says which one and whether it holds anything, a switch which way it went, a drag which one', async () => {
    const a = load();
    a.fieldEdited('details-note', true);
    a.toggled('share-ghost', false);
    a.gesture('scrub');
    await flush();
    expect(sent('field_edited')[0]).toMatchObject({ id: 'details-note', filled: true });
    expect(Object.keys(sent('field_edited')[0])).not.toContain('text');
    expect(sent('toggled')[0]).toMatchObject({ id: 'share-ghost', on: false });
    expect(sent('gesture')[0]).toMatchObject({ id: 'scrub' });
  });

  it('leaving the app says how long it was open', async () => {
    const a = load();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T00:00:00Z'));
    a.appActive(true);
    jest.setSystemTime(new Date('2026-12-01T00:01:30Z'));
    a.appActive(false);
    jest.useRealTimers();
    await flush();
    expect(sent('app_backgrounded')[0]).toMatchObject({ seconds: 90 });
  });
});

describe('EVENTS constant', () => {
  it('exports all required event names', () => {
    expect(EVENTS.APP_OPEN).toBe('app_open');
    expect(EVENTS.SIGNUP_STARTED).toBe('signup_started');
    expect(EVENTS.SIGNUP_COMPLETED).toBe('signup_completed');
    expect(EVENTS.PAYWALL_VIEWED).toBe('paywall_viewed');
    expect(EVENTS.PURCHASE_COMPLETED).toBe('purchase_completed');
    expect(EVENTS.ACCOUNT_DELETED).toBe('account_deleted');
  });
});
