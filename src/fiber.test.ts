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
