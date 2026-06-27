import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeToCommits } from './devtools-hook';

describe('subscribeToCommits', () => {
  beforeEach(() => {
    Reflect.deleteProperty(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__');
  });

  it('returns noop unsubscribe when hook is missing', () => {
    const unsubscribe = subscribeToCommits(() => {});

    expect(() => unsubscribe()).not.toThrow();
  });

  it('subscribes when hook appears after setup', () => {
    vi.useFakeTimers();
    const onCommit = vi.fn();
    const unsubscribe = subscribeToCommits(onCommit);
    const hook = { onCommitFiberRoot: vi.fn() };

    Object.assign(window, { __REACT_DEVTOOLS_GLOBAL_HOOK__: hook });
    vi.advanceTimersByTime(250);
    hook.onCommitFiberRoot(1, 'root', 3);
    unsubscribe();
    vi.useRealTimers();

    expect(onCommit).toHaveBeenCalledWith({ rendererId: 1, root: 'root', priorityLevel: 3 });
  });

  it('does not clobber wrappers installed after subscribing', () => {
    const original = vi.fn();
    const hook = { onCommitFiberRoot: original };
    Object.assign(window, { __REACT_DEVTOOLS_GLOBAL_HOOK__: hook });
    const unsubscribe = subscribeToCommits(vi.fn());
    const laterWrapper = vi.fn();

    hook.onCommitFiberRoot = laterWrapper;
    unsubscribe();

    expect(hook.onCommitFiberRoot).toBe(laterWrapper);
  });

  it('wraps onCommitFiberRoot and restores original on unsubscribe', () => {
    const original = vi.fn();
    const hook = { onCommitFiberRoot: original };
    Object.assign(window, { __REACT_DEVTOOLS_GLOBAL_HOOK__: hook });
    const onCommit = vi.fn();

    const unsubscribe = subscribeToCommits(onCommit);
    hook.onCommitFiberRoot(1, 'root', 3);
    unsubscribe();
    hook.onCommitFiberRoot(2, 'next', 4);

    expect(onCommit).toHaveBeenCalledWith({ rendererId: 1, root: 'root', priorityLevel: 3 });
    expect(original).toHaveBeenCalledTimes(2);
    expect(hook.onCommitFiberRoot).toBe(original);
  });
});
