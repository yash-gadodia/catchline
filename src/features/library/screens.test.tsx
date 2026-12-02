import { weekKey } from '../paywall/entitlements';
import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import LiftsScreen from './LiftsScreen';
import FailureScreen from './FailureScreen';
import TabBar from './TabBar';
import { FAILURE_COPY, FAILURE_REASONS, type FailureReason } from './failures';
import { loadLibrary } from './repository';
import { emptyLibrary } from './seed';
import { useLibraryStore } from './store';

const press = async (el: Parameters<typeof fireEvent.press>[0]) => {
  await act(async () => {
    fireEvent.press(el);
  });
};
const liftsNav = () => ({
  onOpen: jest.fn(),
  onUnlock: jest.fn(),
  onRecord: jest.fn(),
  onImport: jest.fn(),
  onDelete: jest.fn(),
  onDetails: jest.fn(),
});

// These lifts are dated 2026; a date in another year carries its year (#164), so the clock is held in 2026.
const ONLY_DATE = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] as const;
beforeAll(() => jest.useFakeTimers({ now: new Date(2026, 10, 20, 12), doNotFake: [...ONLY_DATE] }));
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  loadLibrary('seeded');
  require('./liftDetails').useLiftDetails.setState({ details: {} });
  require('./liftNames').useLiftNames.setState({ shapes: {} });
  require('./liftNames').useLiftsView.setState({ by: 'day' });
  require('../paywall/usageStore').useUsage.setState({ usage: { lifetime: 0, month: '', thisMonth: 0 } });
});

describe('LiftsScreen', () => {
  it('lists every lift newest first under its day: a still, the time, the load, and nothing about cues', async () => {
    const at = new Date(2026, 2, 11, 14, 32).toISOString();
    useLibraryStore.getState().load({
      ...emptyLibrary(),
      lifts: [
        { id: 'old', movement: 'clean', date: '2026-03-09', status: 'done', analysisId: 'snatch-mock-low', loadKg: 80, thumb: 'asset:snatch/2-knee' },
        { id: 'new', movement: 'snatch', date: '2026-03-11', at, status: 'done', analysisId: 'snatch-mock', loadKg: 62.5, thumb: 'asset:snatch/6-catch' },
        { id: 'bare', movement: 'snatch', date: '2026-03-10', status: 'processing' },
      ],
    });
    const nav = liftsNav();
    const { getByTestId, getAllByTestId, queryByTestId, queryByText } = await render(<LiftsScreen nav={nav} />);
    expect(getAllByTestId(/^lift-title-/).map((n) => n.props.testID)).toEqual(['lift-title-new', 'lift-title-bare', 'lift-title-old']);
    expect(getAllByTestId(/^day-/).map((n) => n.props.testID)).toEqual(['day-2026-03-11', 'day-2026-03-10', 'day-2026-03-09']);
    expect(getByTestId('day-2026-03-11')).toHaveTextContent(/^11 MAR/);
    expect(getByTestId('lift-title-new')).toHaveTextContent('14:32 · 62.5 kg');
    expect(getByTestId('lift-title-bare')).toHaveTextContent('10 Mar');
    expect(getByTestId('lift-detail-bare')).toHaveTextContent('tracking');
    expect(getByTestId('lift-title-old')).toHaveTextContent('9 Mar · 80 kg');
    expect(within(getByTestId('lift-new')).getByTestId('lift-thumb')).toBeOnTheScreen();
    for (const gone of ['cue-strip', 'group', 'movement-chips', 'made-counts']) expect(queryByTestId(gone)).toBeNull();
    expect(queryByText(/best|Trying|possible/)).toBeNull();
    await press(getByTestId('lift-new'));
    expect(nav.onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'new' }));
  });

  it('names lifts by kind and keeps the list to one kind on a tap', async () => {
    const { useLiftNames } = require('./liftNames');
    useLiftNames.setState({ shapes: { 'a-1': 'floor-overhead', 'a-2': 'floor-overhead', 'a-3': 'floor-shoulders' } });
    useLibraryStore.getState().load({
      ...emptyLibrary(),
      lifts: [
        { id: 'l1', movement: 'snatch', date: '2026-03-11', status: 'done', analysisId: 'a-1' },
        { id: 'l2', movement: 'snatch', date: '2026-03-10', status: 'done', analysisId: 'a-2' },
        { id: 'l3', movement: 'snatch', date: '2026-03-09', status: 'done', analysisId: 'a-3' },
        { id: 'l4', movement: 'snatch', date: '2026-03-08', status: 'done', analysisId: 'a-4' },
      ],
    });
    const { getByTestId, getAllByTestId } = await render(<LiftsScreen nav={liftsNav()} />);
    expect(getByTestId('lift-title-l1')).toHaveTextContent('Snatch');
    expect(getByTestId('lift-title-l3')).toHaveTextContent('Clean');
    expect(getByTestId('lift-title-l4')).toHaveTextContent('8 Mar');
    expect(getAllByTestId(/^kind-/).map((n) => n.props.testID)).toEqual(['kind-filter', 'kind-all', 'kind-Snatch', 'kind-Clean']);
    await press(getByTestId('kind-Snatch'));
    expect(getAllByTestId(/^lift-title-/).map((n) => n.props.testID)).toEqual(['lift-title-l1', 'lift-title-l2']);
    await press(getByTestId('kind-all'));
    expect(getAllByTestId(/^lift-title-/)).toHaveLength(4);
  });

  it('says how to sort the lifts in Not sorted yet, and only there', async () => {
    const { useLiftNames, useLiftsView } = require('./liftNames');
    useLiftNames.setState({ shapes: { 'a-1': 'floor-overhead' } });
    useLiftsView.setState({ by: 'kind' });
    useLibraryStore.getState().load({
      ...emptyLibrary(),
      lifts: [
        { id: 'l1', movement: 'snatch', date: '2026-03-11', status: 'done', analysisId: 'a-1' },
        { id: 'l2', movement: 'snatch', date: '2026-03-10', status: 'done', analysisId: 'a-2' },
      ],
    });
    const { getByTestId, getAllByTestId } = await render(<LiftsScreen nav={liftsNav()} />);
    expect(getAllByTestId(/^kind-group-/).map((n) => n.props.testID)).toEqual(['kind-group-Snatch', 'kind-group-none']);
    expect(getAllByTestId(/^kind-sort-hint/)).toHaveLength(1);
    expect(within(getByTestId('kind-group-none')).getByTestId('kind-sort-hint')).toHaveTextContent('Tap ··· on a lift to pick what it was.');
  });

  it("titles a lift by the lifter's own name, with its tags and the first line of its note", async () => {
    const at = new Date(2026, 2, 11, 14, 32).toISOString();
    const { useLiftNames } = require('./liftNames');
    const { useLiftDetails } = require('./liftDetails');
    useLiftNames.setState({ shapes: { 'a-1': 'floor-overhead' } });
    useLiftDetails.setState({
      details: {
        'a-1': { name: 'Opener', tags: ['pr', 'comp prep'], note: 'Felt fast.\nStay over the bar.' },
        l2: { name: 'Warm up', tags: [], note: '' },
      },
    });
    useLibraryStore.getState().load({
      ...emptyLibrary(),
      lifts: [
        { id: 'l1', movement: 'snatch', date: '2026-03-11', at, status: 'done', analysisId: 'a-1', loadKg: 62.5 },
        { id: 'l2', movement: 'snatch', date: '2026-03-10', status: 'done', loadKg: 40 },
        { id: 'l3', movement: 'snatch', date: '2026-03-09', status: 'done', analysisId: 'a-3' },
        { id: 'l4', movement: 'snatch', date: '2026-03-08', status: 'processing' },
      ],
    });
    const nav = liftsNav();
    const { getByTestId, queryByTestId } = await render(<LiftsScreen nav={nav} />);
    expect(getByTestId('lift-title-l1')).toHaveTextContent('Opener');
    expect(getByTestId('lift-detail-l1')).toHaveTextContent('14:32 · 62.5 kg · Snatch');
    expect(getByTestId('lift-tags-l1')).toHaveTextContent('#pr  #comp prep');
    expect(getByTestId('lift-note-l1')).toHaveTextContent('Felt fast. Stay over the bar.');
    expect(getByTestId('lift-note-l1')).toHaveProp('numberOfLines', 1);
    expect(getByTestId('lift-title-l2')).toHaveTextContent('Warm up');
    expect(getByTestId('lift-detail-l2')).toHaveTextContent('10 Mar · 40 kg · Snatch');
    expect(getByTestId('lift-title-l3')).toHaveTextContent('9 Mar');
    for (const none of ['lift-tags-l2', 'lift-note-l2', 'lift-tags-l3', 'lift-note-l3']) expect(queryByTestId(none)).toBeNull();
  });

  it('opens the details from the button on a tracked row, without opening the player or the delete prompt', async () => {
    const nav = liftsNav();
    const { getByTestId, queryByTestId } = await render(<LiftsScreen nav={nav} />);
    expect(getByTestId('lift-details-l-snatch-today')).toHaveProp('accessibilityLabel', 'Name, tags and note');
    await press(getByTestId('lift-details-l-snatch-today'));
    expect(nav.onDetails).toHaveBeenCalledWith(expect.objectContaining({ id: 'l-snatch-today' }));
    expect(nav.onOpen).not.toHaveBeenCalled();
    expect(nav.onDelete).not.toHaveBeenCalled();
    for (const id of ['l-clean', 'l-jerk', 'l-snatch-queued']) expect(queryByTestId(`lift-details-${id}`)).toBeNull();
  });

  it('searches by name, kind, tag, note and weight, together with the kind filter', async () => {
    const { useLiftNames } = require('./liftNames');
    const { useLiftDetails } = require('./liftDetails');
    useLiftNames.setState({ shapes: { a1: 'floor-overhead', a2: 'floor-overhead', a3: 'floor-shoulders', a4: 'floor-shoulders' } });
    useLiftDetails.setState({
      details: {
        a1: { name: 'Opener', tags: ['pr'], note: 'Felt fast' },
        a2: { name: '', tags: ['heavy'], note: 'Hips shot up' },
        a3: { name: '', tags: ['heavy', 'pr'], note: '' },
      },
    });
    const done = (n: number, loadKg?: number) => ({ id: `l${n}`, movement: 'snatch' as const, date: `2026-03-${String(20 - n).padStart(2, '0')}`, status: 'done' as const, analysisId: `a${n}`, loadKg });
    useLibraryStore.getState().load({
      ...emptyLibrary(),
      lifts: [done(1, 62.5), done(2, 70), done(3, 90), done(4, 62.5), done(5), done(6), done(7), { id: 'l8', movement: 'snatch', date: '2026-03-01', status: 'processing', loadKg: 70 }],
    });
    const { getByTestId, getAllByTestId, queryByTestId, queryAllByTestId } = await render(<LiftsScreen nav={liftsNav()} />);
    const rows = () => queryAllByTestId(/^lift-title-/).map((n) => n.props.testID.replace('lift-title-', ''));
    const search = async (text: string) => {
      await act(async () => {
        fireEvent.changeText(getByTestId('lift-search'), text);
      });
    };
    expect(getAllByTestId(/^lift-title-/)).toHaveLength(8);
    expect(queryByTestId('lift-search-clear')).toBeNull();
    await search('open');
    expect(rows()).toEqual(['l1']);
    await search('clean');
    expect(rows()).toEqual(['l3', 'l4']);
    await search('PR');
    expect(rows()).toEqual(['l1', 'l3']);
    await search('hips');
    expect(rows()).toEqual(['l2']);
    await search('62.5');
    expect(rows()).toEqual(['l1', 'l4']);
    await search('70kg');
    expect(rows()).toEqual(['l2', 'l8']);
    await search('heavy shot');
    expect(rows()).toEqual(['l2']);

    await search('pr');
    await press(getByTestId('kind-Clean'));
    expect(rows()).toEqual(['l3']);
    await search('opener');
    expect(rows()).toEqual([]);
    expect(getByTestId('lifts-no-match')).toHaveTextContent('No lifts foundNothing in Clean matches "opener".Clear search');
    await press(getByTestId('kind-all'));
    expect(rows()).toEqual(['l1']);

    await search('zzz');
    expect(getByTestId('lifts-no-match')).toHaveTextContent('No lifts foundNothing matches "zzz". Search looks at names, tags, notes and weights.Clear search');
    await press(getByTestId('lifts-no-match-clear'));
    expect(getByTestId('lift-search')).toHaveProp('value', '');
    expect(rows()).toHaveLength(8);
    await search('zzz');
    await press(getByTestId('lift-search-clear'));
    expect(queryByTestId('lifts-no-match')).toBeNull();
    expect(rows()).toHaveLength(8);
  });

  it('shows and searches every load in lb when the lifter picked lb', async () => {
    require('../onboarding/store').useOnboarding.setState({ units: 'lb' });
    const done = (n: number, loadKg?: number) => ({ id: `l${n}`, movement: 'snatch' as const, date: `2026-03-${String(20 - n).padStart(2, '0')}`, status: 'done' as const, analysisId: `a${n}`, loadKg });
    useLibraryStore.getState().load({ ...emptyLibrary(), lifts: [done(1, 72.5), done(2, 100), done(3), done(4), done(5), done(6), done(7), done(8)] });
    try {
      const { getByTestId, queryAllByTestId, queryByText } = await render(<LiftsScreen nav={liftsNav()} />);
      expect(getByTestId('lift-title-l1')).toHaveTextContent('19 Mar · 160 lb');
      expect(getByTestId('lift-title-l2')).toHaveTextContent('18 Mar · 220.5 lb');
      expect(queryByText(/kg/)).toBeNull();
      const rows = () => queryAllByTestId(/^lift-title-/).map((n) => n.props.testID.replace('lift-title-', ''));
      await act(async () => {
        fireEvent.changeText(getByTestId('lift-search'), '160lb');
      });
      expect(rows()).toEqual(['l1']);
      await act(async () => {
        fireEvent.changeText(getByTestId('lift-search'), '72.5 kg');
      });
      expect(rows()).toEqual([]);
    } finally {
      require('../onboarding/store').useOnboarding.setState({ units: 'kg' });
    }
  });

  it('keeps the search field away until there are eight lifts', async () => {
    const lifts = Array.from({ length: 7 }, (_, n) => ({ id: `l${n}`, movement: 'snatch' as const, date: `2026-03-${String(10 + n)}`, status: 'done' as const }));
    useLibraryStore.getState().load({ ...emptyLibrary(), lifts });
    const { queryByTestId, getByTestId } = await render(<LiftsScreen nav={liftsNav()} />);
    expect(queryByTestId('lift-search')).toBeNull();
    await act(async () => {
      useLibraryStore.getState().load({ ...emptyLibrary(), lifts: [...lifts, { id: 'l7', movement: 'snatch', date: '2026-03-17', status: 'done' }] });
    });
    expect(getByTestId('lift-search')).toHaveProp('placeholder', 'Search lifts');
  });

  it('shows every row state of the seeded library, with Unlock only on the queued lift', async () => {
    const nav = liftsNav();
    const { getByTestId, queryByTestId } = await render(<LiftsScreen nav={nav} />);
    expect(getByTestId('lift-detail-l-clean')).toHaveTextContent('tracking');
    expect(getByTestId('lift-detail-l-jerk')).toHaveTextContent("Couldn't see the bar at the catch");
    expect(getByTestId('lift-detail-l-snatch-queued')).toHaveTextContent('Queued · free videos used');
    expect(queryByTestId('retake-l-jerk')).toBeNull();
    await press(getByTestId('unlock-l-snatch-queued'));
    expect(nav.onUnlock).toHaveBeenCalledTimes(1);
  });

  it('starts day one with Import first and Record second, and no demo', async () => {
    loadLibrary('empty');
    const nav = liftsNav();
    const { getByTestId, getByText, queryByTestId } = await render(<LiftsScreen nav={nav} />);
    expect(getByTestId('lifts-empty')).toBeOnTheScreen();
    expect(getByText('Add your first lift.')).toBeOnTheScreen();
    expect(getByText('Any lift or gymnastics clip. Whole body in frame.')).toBeOnTheScreen();
    await press(getByTestId('empty-import'));
    await press(getByTestId('empty-record'));
    expect(nav.onImport).toHaveBeenCalledTimes(1);
    expect(nav.onRecord).toHaveBeenCalledTimes(1);
    expect(queryByTestId('empty-demo')).toBeNull();
  });

  it('at large text sizes nothing on Lifts has a fixed height and the empty screen scrolls (#114)', async () => {
    loadLibrary('empty');
    const empty = await render(<LiftsScreen nav={liftsNav()} />);
    expect(empty.getByTestId('lifts-empty').type).toBe('RCTScrollView');
    expect(empty.getByText('Add your first lift.')).toHaveProp('maxFontSizeMultiplier', 1.5);
    expect(empty.getByTestId('free-chip')).toHaveStyle({ minHeight: 44 });
    expect(empty.getByTestId('free-chip')).not.toHaveStyle({ height: 44 });
    loadLibrary('seeded');
    require('./liftNames').useLiftNames.setState({ shapes: { 'snatch-mock': 'floor-overhead', 'snatch-mock-low': 'floor-shoulders' } });
    const full = await render(<LiftsScreen nav={liftsNav()} />);
    expect(full.getByTestId('lifts-by-day')).toHaveStyle({ minHeight: 40 });
    expect(full.getByTestId('lifts-by-day')).not.toHaveStyle({ height: 40 });
  });
});

describe('bar speed on the Lifts rows', () => {
  afterEach(() => {
    require('./speedStory').useLiftPeaks.setState({ peaks: {} });
    require('./liftNames').useLiftNames.setState({ shapes: {}, chosen: {} });
  });

  it("a tracked lift's row ends with its peak bar speed, and the fastest of a kind says so", async () => {
    loadLibrary('seeded');
    require('./liftNames').useLiftNames.setState({ shapes: { 'snatch-mock': 'floor-overhead', 'snatch-mock-miss': 'floor-overhead', 'snatch-mock-low': 'floor-shoulders' }, chosen: {} });
    require('./speedStory').useLiftPeaks.setState({ peaks: { 'snatch-mock': 2.3, 'snatch-mock-miss': 2.12, 'snatch-mock-low': 1.5 } });
    const { getByTestId, queryByTestId } = await render(<LiftsScreen nav={liftsNav()} />);
    expect(getByTestId('lift-peak-l-snatch-today')).toHaveTextContent('2.30 m/s');
    expect(getByTestId('lift-fastest-l-snatch-today')).toHaveTextContent('Fastest');
    expect(getByTestId('lift-peak-l-snatch-miss')).toHaveTextContent('2.12 m/s');
    expect(queryByTestId('lift-fastest-l-snatch-miss')).toBeNull();
    // the only clean has nothing to be faster than
    expect(getByTestId('lift-peak-l-snatch-low')).toHaveTextContent('1.50 m/s');
    expect(queryByTestId('lift-fastest-l-snatch-low')).toBeNull();
  });
});

describe('TabBar', () => {
  it('marks the active tab and makes the centre button Import', async () => {
    const onTab = jest.fn();
    const onImport = jest.fn();
    const { getByTestId, getByText, getAllByRole } = await render(<TabBar active="me" onTab={onTab} onImport={onImport} />);
    expect(getAllByRole('tab')).toHaveLength(2);
    expect(getByTestId('tab-me')).toHaveStyle({ minHeight: 56 });
    expect(getByTestId('tab-me')).not.toHaveStyle({ height: 56 });
    expect(getByTestId('tab-me')).toBeSelected();
    expect(getByTestId('tab-index')).not.toBeSelected();
    expect(getByText('You')).toBeOnTheScreen();
    await press(getByTestId('tab-index'));
    expect(onTab).toHaveBeenCalledWith('index');
    expect(getByTestId('tab-import')).toHaveProp('accessibilityLabel', 'Import a video');
    await press(getByTestId('tab-import'));
    expect(onImport).toHaveBeenCalledTimes(1);
  });
});

describe('TabBar with Learn a tab', () => {
  it('keeps the + in the bar, after the three tabs, and Lifts has none of its own', async () => {
    const onImport = jest.fn();
    const { getByTestId, getAllByRole, toJSON } = await render(<TabBar active="index" learn onTab={jest.fn()} onImport={onImport} />);
    expect(getAllByRole('tab')).toHaveLength(3);
    const order = JSON.stringify(toJSON()).match(/tab-(index|learn|me|import)/g);
    expect(order).toEqual(['tab-index', 'tab-learn', 'tab-me', 'tab-import']);
    expect(getByTestId('tab-import')).toHaveProp('accessibilityLabel', 'Import a video');
    await press(getByTestId('tab-import'));
    expect(onImport).toHaveBeenCalledTimes(1);

    const open = jest.spyOn(require('../learn/lifts'), 'learnOpen').mockReturnValue(true);
    loadLibrary('seeded');
    const lifts = await render(<LiftsScreen nav={liftsNav()} />);
    expect(lifts.queryByTestId('lifts-import')).toBeNull();
    open.mockRestore();
  });
});

describe('FailureScreen', () => {
  it.each(FAILURE_REASONS)('renders %s with its cause, fix and primary action', async (reason) => {
    const onAction = jest.fn();
    const { getByText, getByTestId } = await render(
      <FailureScreen reason={reason} header="Snatch · 62.5 kg · frame 158" refCode="7f3a21" onAction={onAction} />
    );
    const copy = FAILURE_COPY[reason];
    expect(getByText(copy.title)).toBeOnTheScreen();
    expect(getByText(copy.body)).toBeOnTheScreen();
    expect(getByTestId('failure-header')).toHaveTextContent('Snatch · 62.5 kg · frame 158');
    await press(getByTestId('failure-primary'));
    expect(onAction).toHaveBeenCalledWith(copy.primary.action);
  });

  // #17: the longest body (unsupported_movement) overflowed the fixed copy block and the pinned
  // actions painted over its last line, so "The clip stays in your library." could not be read.
  it.each(FAILURE_REASONS)('%s: the body stays reachable in the scrollable copy block', async (reason) => {
    const { getByTestId } = await render(<FailureScreen reason={reason} header="Snatch" refCode="7f3a21" onAction={jest.fn()} />);
    const block = getByTestId('failure-copy');
    expect(block.type).toBe('RCTScrollView');
    expect(within(block).getByText(FAILURE_COPY[reason].body)).toBeOnTheScreen();
  });

  it('describes the refused lift with its own refusal line, never a canned movement', async () => {
    const { getByTestId, queryByText } = await render(
      <FailureScreen reason="unsupported_movement" header="Snatch" refCode="x" detail="No floor-to-overhead lift found in this clip." onAction={jest.fn()} />
    );
    expect(getByTestId('failure-readout')).toHaveTextContent('No floor-to-overhead lift found in this clip.');
    expect(queryByText(/wall walk/i)).toBeNull();
  });

  it('shows no readout for a refused lift with nothing real to say', async () => {
    const { queryByTestId, queryByText } = await render(<FailureScreen reason="unsupported_movement" header="" refCode="x" onAction={jest.fn()} />);
    expect(queryByTestId('failure-readout')).toBeNull();
    expect(queryByText(/wall walk/i)).toBeNull();
  });

  it('shows the native error under the copy of an unreadable clip', async () => {
    const native = 'Could not analyse on device: clip_unreadable: Cannot Decode';
    const { getByTestId } = await render(<FailureScreen reason="clip_unreadable" header="" refCode="x" detail={native} onAction={jest.fn()} />);
    expect(getByTestId('failure-detail')).toHaveTextContent(native);
  });

  it('lets the lifter pick between two people', async () => {
    const onAction = jest.fn();
    const { getByTestId } = await render(<FailureScreen reason="multiple_lifters" header="Snatch" refCode="x" onAction={onAction} />);
    await press(getByTestId('failure-alt'));
    expect(onAction).toHaveBeenCalledWith('pickB');
  });

  it('shows the generic copy for a reason it does not know and never prints the raw string', async () => {
    const raw = 'ZeroDivisionError: division by zero' as FailureReason;
    const { getByText, queryByText, getByTestId } = await render(<FailureScreen reason={raw} header="Snatch" refCode="7f3a21" onAction={jest.fn()} />);
    expect(getByText(FAILURE_COPY.unknown.title)).toBeOnTheScreen();
    expect(getByText(FAILURE_COPY.unknown.body)).toBeOnTheScreen();
    expect(getByTestId('failure-unknown')).toBeOnTheScreen();
    expect(queryByText(/ZeroDivisionError/)).toBeNull();
    expect(queryByText(/division by zero/)).toBeNull();
  });

  it('owns our own errors with a reference and no charge', async () => {
    const { getByText } = await render(<FailureScreen reason="unknown" header="Snatch" refCode="7f3a21" onAction={jest.fn()} />);
    expect(getByText('ref 7f3a21')).toBeOnTheScreen();
    expect(getByText(/didn't use one of your videos/)).toBeOnTheScreen();
    await press(getByText('ref 7f3a21'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('7f3a21');
    expect(getByText('Copied ref')).toBeOnTheScreen();
  });
});

describe('LiftsScreen with the backend on', () => {
  const backend = require('../../data/backend');
  const { usePurchases } = require('../purchases/usePurchases');
  const { useUsage } = require('../paywall/usageStore');
  // the tier is reset before each test, while nothing is mounted (after one, the screen still is and would re-render)
  beforeEach(() => {
    usePurchases.setState({ tier: 'free' });
    jest.spyOn(backend, 'backendEnabled').mockReturnValue(true);
  });
  afterEach(() => jest.restoreAllMocks());

  it('the free-videos chip follows a purchase without a library sync', async () => {
    useUsage.setState({ usage: { lifetime: 2, week: weekKey(new Date()), thisWeek: 0 } });
    const { getByText, queryByTestId } = await render(<LiftsScreen nav={liftsNav()} />);
    expect(getByText('1 free video')).toBeOnTheScreen();
    await act(async () => {
      usePurchases.setState({ tier: 'pull' });
    });
    expect(queryByTestId('free-chip')).toBeNull();
  });

  it('a long press asks to delete the lift', async () => {
    const nav = liftsNav();
    const { getByTestId } = await render(<LiftsScreen nav={nav} />);
    await act(async () => {
      fireEvent(getByTestId('lift-l-snatch-today'), 'longPress');
    });
    expect(nav.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'l-snatch-today' }));
  });
});
