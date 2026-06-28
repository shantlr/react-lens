import { describe, expect, it } from 'vitest';
import { collectRenderedFibers, findNearestDomElementFromFiber } from './fiber';

describe('collectRenderedFibers', () => {
  it('collects named function component fibers with props', () => {
    function App() {}
    function Child() {}

    const child = { type: Child, memoizedProps: { id: 1 }, actualDuration: 2.5, child: null, sibling: null };
    const app = { type: App, memoizedProps: { title: 'x' }, child, sibling: null };
    const root = { current: { child: app } };

    expect(collectRenderedFibers(root).map(({ fiber, ...snapshot }) => snapshot)).toEqual([
      { id: 'App:0', name: 'App', props: { title: 'x' }, depth: 0, parentId: null, ownerStack: [] },
      { id: 'Child:1', name: 'Child', props: { id: 1 }, actualDuration: 2.5, depth: 1, parentId: 'App:0', ownerStack: [] },
    ]);
  });

  it('links component snapshots to nearest host DOM element', () => {
    function App() {}

    const element = document.createElement('main');
    const host = { type: 'main', stateNode: element, memoizedProps: {}, child: null, sibling: null };
    const app = { type: App, memoizedProps: {}, child: host, sibling: null };
    const root = { current: { child: app } };

    expect(findNearestDomElementFromFiber(collectRenderedFibers(root)[0].fiber)).toBe(element);
  });

  it('collects source, owner stack, and DOM selector metadata', () => {
    function App() {}
    function Parent() {}
    function Child() {}

    const element = document.createElement('button');
    element.id = 'save';
    element.className = 'primary large';
    const owner = { type: Parent, memoizedProps: {}, child: null, sibling: null };
    const host = { type: 'button', stateNode: element, memoizedProps: {}, child: null, sibling: null };
    const child = {
      type: Child,
      memoizedProps: {},
      _debugSource: { fileName: '/src/Child.tsx', lineNumber: 12, columnNumber: 3 },
      _debugOwner: owner,
      child: host,
      sibling: null,
    };
    const app = { type: App, memoizedProps: {}, child, sibling: null };
    const root = { current: { child: app } };

    expect(collectRenderedFibers(root)[1]).toMatchObject({
      name: 'Child',
      source: { fileName: '/src/Child.tsx', lineNumber: 12, columnNumber: 3 },
      ownerStack: ['Parent'],
      domSelector: 'button#save.primary.large',
    });
  });

  it('collects changed state hook values', () => {
    function App() {}

    const previousHook = { memoizedState: 1, queue: { dispatch() {} }, next: null };
    const currentHook = { memoizedState: 2, queue: { dispatch() {} }, next: null };
    const previous = { type: App, memoizedProps: {}, memoizedState: previousHook, child: null, sibling: null };
    const app = { type: App, memoizedProps: {}, memoizedState: currentHook, alternate: previous, flags: 1, _debugHookTypes: ['State'], child: null, sibling: null };
    const root = { current: { child: app } };

    expect(collectRenderedFibers(root)[0].hookChanges).toEqual([
      { index: 0, kindIndex: 1, kind: 'state', hookType: 'State', previous: 1, current: 2 },
    ]);
  });

  it('does not collect subtree-only parents as self renders', () => {
    function Parent() {}
    function Child() {}

    const previousParent = { type: Parent, memoizedProps: {}, child: null, sibling: null };
    const previousChild = { type: Child, memoizedProps: { count: 1 }, child: null, sibling: null };
    const child = { type: Child, memoizedProps: { count: 2 }, alternate: previousChild, flags: 1, child: null, sibling: null };
    const parent = { type: Parent, memoizedProps: {}, alternate: previousParent, subtreeFlags: 1, child, sibling: null };
    const root = { current: { child: parent } };

    expect(collectRenderedFibers(root).map((snapshot) => snapshot.name)).toEqual(['Child']);
  });

  it('collects changed external store hook values', () => {
    function App() {}

    function readStore() {}

    const previousHook = { memoizedState: 'closed', queue: { getSnapshot: readStore }, next: null };
    const currentHook = { memoizedState: 'open', queue: { getSnapshot: readStore }, next: null };
    const previous = { type: App, memoizedProps: {}, memoizedState: previousHook, child: null, sibling: null };
    const app = { type: App, memoizedProps: {}, memoizedState: currentHook, alternate: previous, flags: 1, _debugHookTypes: ['SyncExternalStore'], child: null, sibling: null };
    const root = { current: { child: app } };

    expect(collectRenderedFibers(root)[0].hookChanges).toEqual([
      { index: 0, kindIndex: 1, kind: 'external-store', hookType: 'SyncExternalStore', source: 'readStore', identity: 'store:1', previous: 'closed', current: 'open' },
    ]);
  });

  it('does not report external store when hook type disagrees with queue metadata', () => {
    function App() {}

    function getVersion() {}

    const previousHook = { memoizedState: 4, queue: { getSnapshot: getVersion }, next: null };
    const currentHook = { memoizedState: 5, queue: { getSnapshot: getVersion }, next: null };
    const previous = { type: App, memoizedProps: {}, memoizedState: previousHook, child: null, sibling: null };
    const app = { type: App, memoizedProps: {}, memoizedState: currentHook, alternate: previous, flags: 1, _debugHookTypes: ['Memo'], child: null, sibling: null };
    const root = { current: { child: app } };

    expect(collectRenderedFibers(root)[0].hookChanges).toBeUndefined();
  });

  it('skips React Lens overlay components', () => {
    function Overlay() {}

    const lensRoot = document.createElement('div');
    lensRoot.id = 'react-lens-root';
    const panel = document.createElement('section');
    lensRoot.appendChild(panel);
    const host = { type: 'section', stateNode: panel, memoizedProps: {}, child: null, sibling: null };
    const overlay = { type: Overlay, memoizedProps: { batches: [] }, child: host, sibling: null };
    const root = { current: { child: overlay } };

    expect(collectRenderedFibers(root)).toEqual([]);
  });

  it('skips React Lens overlay roots', () => {
    function Overlay() {}

    const lensRoot = document.createElement('div');
    lensRoot.id = 'react-lens-root';
    const overlay = { type: Overlay, memoizedProps: { batches: [] }, child: null, sibling: null };
    const root = { current: { stateNode: { containerInfo: lensRoot }, child: overlay } };

    expect(collectRenderedFibers(root)).toEqual([]);
  });

  it('skips host element fibers', () => {
    const div = { type: 'div', memoizedProps: {}, child: null, sibling: null };
    const root = { current: { child: div } };

    expect(collectRenderedFibers(root)).toEqual([]);
  });
});
