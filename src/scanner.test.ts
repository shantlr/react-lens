import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createScanner } from './scanner';

describe('createScanner', () => {
  beforeEach(() => {
    Reflect.deleteProperty(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__');
    document.body.innerHTML = '';
  });

  it('starts and stops commit subscription', () => {
    const hook = { onCommitFiberRoot: vi.fn() };
    Object.assign(window, { __REACT_DEVTOOLS_GLOBAL_HOOK__: hook });
    const scanner = createScanner({ onRenderEvents: vi.fn() });

    scanner.start();
    const wrapped = hook.onCommitFiberRoot;
    scanner.stop();

    expect(wrapped).not.toBe(hook.onCommitFiberRoot);
    expect(document.getElementById('react-lens-root')).toBeNull();
  });

  it('does not reset app snapshots when the overlay commits', () => {
    function App() {}

    const onRenderEvents = vi.fn();
    const hook = { onCommitFiberRoot: vi.fn() };
    Object.assign(window, { __REACT_DEVTOOLS_GLOBAL_HOOK__: hook });
    const scanner = createScanner({ onRenderEvents });
    scanner.start();

    hook.onCommitFiberRoot(1, { current: { child: { type: App, memoizedProps: { count: 1 }, child: null, sibling: null } } }, 0);

    const lensRoot = document.createElement('div');
    lensRoot.id = 'react-lens-root';
    hook.onCommitFiberRoot(1, { current: { stateNode: { containerInfo: lensRoot }, child: null } }, 0);

    hook.onCommitFiberRoot(1, { current: { child: { type: App, memoizedProps: { count: 2 }, child: null, sibling: null } } }, 0);

    expect(onRenderEvents).toHaveBeenLastCalledWith([
      expect.objectContaining({ name: 'App', changedProps: ['count'], cause: 'props-changed' }),
    ]);

    scanner.stop();
  });
});
