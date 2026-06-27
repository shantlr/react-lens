import type { CommitEvent } from './types';

type DevToolsHook = {
  onCommitFiberRoot?: (...args: unknown[]) => unknown;
};

declare global {
  interface Window {
    __REACT_DEVTOOLS_GLOBAL_HOOK__?: DevToolsHook;
  }
}

export function subscribeToCommits(onCommit: (event: CommitEvent) => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let unsubscribe = () => {};
  let disposed = false;

  function install(): boolean {
    const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;

    if (!hook) {
      return false;
    }

    const original = hook.onCommitFiberRoot;
    let active = true;

    const wrapped = (...args: unknown[]) => {
      if (active) {
        const [rendererId, root, priorityLevel] = args;
        onCommit({ rendererId: Number(rendererId), root, priorityLevel });
      }

      return original?.(...args);
    };

    hook.onCommitFiberRoot = wrapped;
    unsubscribe = () => {
      active = false;

      if (hook.onCommitFiberRoot === wrapped) {
        hook.onCommitFiberRoot = original;
      }
    };

    return true;
  }

  if (install()) {
    return () => unsubscribe();
  }

  const interval = window.setInterval(() => {
    if (disposed || !install()) {
      return;
    }

    window.clearInterval(interval);
  }, 250);

  return () => {
    disposed = true;
    window.clearInterval(interval);
    unsubscribe();
  };
}
