import { beforeEach, describe, expect, it } from 'vitest';
import { diffSnapshots, resetDiffStateForTests } from './diff';
import type { ComponentSnapshot } from './types';

const base: ComponentSnapshot = {
  id: 'App:0',
  name: 'App',
  props: {},
  depth: 0,
  parentId: null,
  ownerStack: [],
};

describe('diffSnapshots', () => {
  beforeEach(() => {
    resetDiffStateForTests();
  });

  it('drops initial renders', () => {
    expect(diffSnapshots([], [{ ...base }])).toEqual([]);
  });

  it('marks changed props', () => {
    const previous = [{ ...base, props: { count: 1, label: 'x' } }];
    const current = [{ ...base, props: { count: 2, label: 'x' } }];

    expect(diffSnapshots(previous, current)).toEqual([
      {
        ...base,
        props: { count: 2, label: 'x' },
        changedProps: ['count'],
        propChanges: [{ name: 'count', previous: 1, current: 2 }],
        cause: 'props-changed',
        renderCount: 1,
      },
    ]);
  });

  it('drops unchanged rendered snapshots', () => {
    const previous = [{ ...base, props: { count: 1 } }];
    const current = [{ ...base, props: { count: 1 } }];

    expect(diffSnapshots(previous, current)).toEqual([]);
  });

  it('marks changed state hooks without prop changes', () => {
    const current = [{ ...base, hookChanges: [{ index: 0, kindIndex: 1, kind: 'state' as const, previous: 1, current: 2 }] }];

    expect(diffSnapshots([{ ...base }], current)).toEqual([
      {
        ...base,
        hookChanges: [{ index: 0, kindIndex: 1, kind: 'state', previous: 1, current: 2 }],
        changedProps: [],
        propChanges: [],
        cause: 'state-changed',
        renderCount: 1,
      },
    ]);
  });

  it('marks changed external store hooks without prop changes', () => {
    const current = [{ ...base, hookChanges: [{ index: 1, kindIndex: 1, kind: 'external-store' as const, previous: 'a', current: 'b' }] }];

    expect(diffSnapshots([{ ...base }], current)).toEqual([
      {
        ...base,
        hookChanges: [{ index: 1, kindIndex: 1, kind: 'external-store', previous: 'a', current: 'b' }],
        changedProps: [],
        propChanges: [],
        cause: 'external-store-changed',
        renderCount: 1,
      },
    ]);
  });

  it('drops unchanged parents and siblings for changed descendants', () => {
    const parent = { ...base, id: 'Parent:0', name: 'Parent', props: { count: 1 } };
    const child = { ...base, id: 'Child:1', name: 'Child', props: { value: 1 }, depth: 1, parentId: 'Parent:0' };
    const sibling = { ...base, id: 'Sibling:2', name: 'Sibling', props: { stable: true }, depth: 1, parentId: 'Parent:0' };

    expect(diffSnapshots(
      [parent, child, sibling],
      [parent, { ...child, props: { value: 2 } }, sibling],
    )).toEqual([
      {
        ...child,
        props: { value: 2 },
        changedProps: ['value'],
        propChanges: [{ name: 'value', previous: 1, current: 2 }],
        cause: 'props-changed',
        renderCount: 1,
      },
    ]);
  });

  it('does not show re-observed snapshots without previous commit props', () => {
    const other = { ...base, id: 'Other:0', name: 'Other' };

    expect(diffSnapshots([], [{ ...base, props: { count: 1 } }])).toEqual([]);
    expect(diffSnapshots([{ ...base, props: { count: 1 } }], [other])).toEqual([]);
    expect(diffSnapshots([other], [{ ...base, props: { count: 1 } }])).toEqual([]);
  });

  it('does not diff against older snapshots outside the previous commit', () => {
    const other = { ...base, id: 'Other:0', name: 'Other' };

    diffSnapshots([], [{ ...base, props: { count: 1 } }]);
    diffSnapshots([{ ...base, props: { count: 1 } }], [other]);

    expect(diffSnapshots([other], [{ ...base, props: { count: 2 } }])).toEqual([]);
  });
});
