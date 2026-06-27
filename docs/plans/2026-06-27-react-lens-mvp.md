# React Lens MVP Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build React DOM 19 runtime scanner that shows which components re-rendered and best-effort reasons, with SDK enable/disable controls.

**Architecture:** Ship a dev-only runtime package imported from app entry. It hooks React DevTools global hook commit events, walks Fiber tree, diffs previous/current props, stores render events, and renders isolated overlay UI into its own DOM root. SDK exposes idempotent lifecycle APIs so callers can enable or disable scanning at runtime.

**Tech Stack:** TypeScript, Vite library mode, React 19 peer dependency, Vitest, jsdom, @testing-library/react.

---

### Task 0: Repository Init

**Files:**
- Create: `.git/` through `git init`

**Step 1: Initialize git repository**

Run: `git init`
Expected: empty git repository initialized.

**Step 2: Verify status**

Run: `git status --short`
Expected: plan file appears as untracked.

**Step 3: Commit plan**

Run:

```bash
git add docs/plans/2026-06-27-react-lens-mvp.md
git commit -m "docs: add react lens mvp plan"
```

---

### Task 1: Project Skeleton

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `vitest.config.ts`
- Create: `src/index.ts`
- Create: `src/types.ts`
- Create: `README.md`
- Create: `.gitignore`

**Step 1: Create package metadata**

Write `package.json`:

```json
{
  "name": "react-lens",
  "version": "0.0.0",
  "type": "module",
  "private": true,
  "main": "./dist/index.cjs",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    }
  },
  "scripts": {
    "build": "vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "peerDependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@testing-library/react": "latest",
    "@types/node": "latest",
    "@types/react": "latest",
    "@types/react-dom": "latest",
    "@vitejs/plugin-react": "latest",
    "jsdom": "latest",
    "react": "latest",
    "react-dom": "latest",
    "typescript": "latest",
    "vite": "latest",
    "vitest": "latest"
  }
}
```

**Step 2: Create TypeScript config**

Write `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["DOM", "DOM.Iterable", "ES2022"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true
  },
  "include": ["src", "*.config.ts"]
}
```

**Step 3: Create Vite config**

Write `vite.config.ts`:

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'ReactLens',
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.js' : 'index.cjs'),
    },
    rollupOptions: {
      external: ['react', 'react-dom', 'react-dom/client'],
    },
  },
});
```

**Step 4: Create Vitest config**

Write `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
```

**Step 5: Create minimal public API placeholders**

Write `src/types.ts`:

```ts
export type ReactLensOptions = {
  enabled?: boolean;
};
```

Write `src/index.ts`:

```ts
export type { ReactLensOptions } from './types';
```

**Step 6: Add docs and ignores**

Write `README.md`:

```md
# React Lens

Runtime React render scanner focused on why components re-render.
```

Write `.gitignore`:

```gitignore
node_modules
dist
.DS_Store
coverage
```

**Step 7: Install dependencies**

Run: `npm install`

Expected: dependencies installed, `package-lock.json` created.

**Step 8: Verify baseline**

Run: `npm run typecheck && npm run test && npm run build`
Expected: typecheck passes, tests pass with no tests, build succeeds.

**Step 9: Commit**

Run:

```bash
git add .
git commit -m "chore: scaffold react lens package"
```

---

### Task 2: SDK Lifecycle

**Files:**
- Create: `src/lifecycle.ts`
- Create: `src/lifecycle.test.ts`
- Modify: `src/index.ts`
- Modify: `src/types.ts`

**Step 1: Write failing lifecycle tests**

Write `src/lifecycle.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, disable, enable, isEnabled, resetForTests } from './lifecycle';

describe('lifecycle', () => {
  beforeEach(() => {
    resetForTests();
  });

  it('starts disabled until enabled', () => {
    expect(isEnabled()).toBe(false);

    enable();

    expect(isEnabled()).toBe(true);
  });

  it('can be disabled after enabling', () => {
    enable();
    disable();

    expect(isEnabled()).toBe(false);
  });

  it('accepts enabled false through configure', () => {
    configure({ enabled: false });

    expect(isEnabled()).toBe(false);
  });

  it('accepts enabled true through configure', () => {
    configure({ enabled: true });

    expect(isEnabled()).toBe(true);
  });

  it('runs start and stop callbacks once', () => {
    const start = vi.fn();
    const stop = vi.fn();

    configure({ onStart: start, onStop: stop });
    enable();
    enable();
    disable();
    disable();

    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
```

**Step 2: Run test to verify failure**

Run: `npm run test -- src/lifecycle.test.ts`
Expected: FAIL because `src/lifecycle.ts` does not exist.

**Step 3: Implement lifecycle**

Write `src/types.ts`:

```ts
export type ReactLensOptions = {
  enabled?: boolean;
  onStart?: () => void;
  onStop?: () => void;
};
```

Write `src/lifecycle.ts`:

```ts
import type { ReactLensOptions } from './types';

let enabled = false;
let options: ReactLensOptions = {};

export function configure(nextOptions: ReactLensOptions = {}): void {
  options = { ...options, ...nextOptions };

  if (nextOptions.enabled === true) {
    enable();
  }

  if (nextOptions.enabled === false) {
    disable();
  }
}

export function enable(): void {
  if (enabled) {
    return;
  }

  enabled = true;
  options.onStart?.();
}

export function disable(): void {
  if (!enabled) {
    return;
  }

  enabled = false;
  options.onStop?.();
}

export function isEnabled(): boolean {
  return enabled;
}

export function resetForTests(): void {
  enabled = false;
  options = {};
}
```

Modify `src/index.ts`:

```ts
export { configure, disable, enable, isEnabled } from './lifecycle';
export type { ReactLensOptions } from './types';
```

**Step 4: Run tests**

Run: `npm run test -- src/lifecycle.test.ts`
Expected: PASS.

**Step 5: Run typecheck**

Run: `npm run typecheck`
Expected: PASS.

**Step 6: Commit**

Run:

```bash
git add src/index.ts src/types.ts src/lifecycle.ts src/lifecycle.test.ts
git commit -m "feat: add sdk lifecycle controls"
```

---

### Task 3: DevTools Hook Adapter

**Files:**
- Create: `src/devtools-hook.ts`
- Create: `src/devtools-hook.test.ts`
- Modify: `src/types.ts`

**Step 1: Write failing tests**

Write `src/devtools-hook.test.ts`:

```ts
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
```

**Step 2: Run test to verify failure**

Run: `npm run test -- src/devtools-hook.test.ts`
Expected: FAIL because module missing.

**Step 3: Implement hook adapter**

Modify `src/types.ts`:

```ts
export type ReactLensOptions = {
  enabled?: boolean;
  onStart?: () => void;
  onStop?: () => void;
};

export type CommitEvent = {
  rendererId: number;
  root: unknown;
  priorityLevel: unknown;
};
```

Write `src/devtools-hook.ts`:

```ts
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
  const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;

  if (!hook) {
    return () => {};
  }

  const original = hook.onCommitFiberRoot;

  hook.onCommitFiberRoot = (...args: unknown[]) => {
    const [rendererId, root, priorityLevel] = args;
    onCommit({ rendererId: Number(rendererId), root, priorityLevel });
    return original?.(...args);
  };

  return () => {
    hook.onCommitFiberRoot = original;
  };
}
```

**Step 4: Run tests**

Run: `npm run test -- src/devtools-hook.test.ts`
Expected: PASS.

**Step 5: Run all checks**

Run: `npm run typecheck && npm run test`
Expected: PASS.

**Step 6: Commit**

Run:

```bash
git add src/types.ts src/devtools-hook.ts src/devtools-hook.test.ts
git commit -m "feat: observe react commit events"
```

---

### Task 4: Fiber Tree Extraction

**Files:**
- Create: `src/fiber.ts`
- Create: `src/fiber.test.ts`
- Modify: `src/types.ts`

**Step 1: Write failing tests**

Write `src/fiber.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { collectRenderedFibers } from './fiber';

describe('collectRenderedFibers', () => {
  it('collects named function component fibers with props', () => {
    function App() {}
    function Child() {}

    const child = { type: Child, memoizedProps: { id: 1 }, child: null, sibling: null };
    const app = { type: App, memoizedProps: { title: 'x' }, child, sibling: null };
    const root = { current: { child: app } };

    expect(collectRenderedFibers(root)).toEqual([
      { id: 'App:0', name: 'App', props: { title: 'x' }, depth: 0, parentId: null },
      { id: 'Child:1', name: 'Child', props: { id: 1 }, depth: 1, parentId: 'App:0' },
    ]);
  });

  it('skips host element fibers', () => {
    const div = { type: 'div', memoizedProps: {}, child: null, sibling: null };
    const root = { current: { child: div } };

    expect(collectRenderedFibers(root)).toEqual([]);
  });
});
```

**Step 2: Run test to verify failure**

Run: `npm run test -- src/fiber.test.ts`
Expected: FAIL because module missing.

**Step 3: Implement fiber extraction**

Modify `src/types.ts`:

```ts
export type ReactLensOptions = {
  enabled?: boolean;
  onStart?: () => void;
  onStop?: () => void;
};

export type CommitEvent = {
  rendererId: number;
  root: unknown;
  priorityLevel: unknown;
};

export type ComponentSnapshot = {
  id: string;
  name: string;
  props: Record<string, unknown>;
  depth: number;
  parentId: string | null;
};
```

Write `src/fiber.ts`:

```ts
import type { ComponentSnapshot } from './types';

type FiberLike = {
  type?: unknown;
  elementType?: unknown;
  memoizedProps?: unknown;
  child?: FiberLike | null;
  sibling?: FiberLike | null;
};

type RootLike = {
  current?: FiberLike | null;
};

export function collectRenderedFibers(root: unknown): ComponentSnapshot[] {
  const current = (root as RootLike | null)?.current;
  const snapshots: ComponentSnapshot[] = [];
  let index = 0;

  function visit(fiber: FiberLike | null | undefined, depth: number, parentId: string | null): void {
    let currentFiber = fiber;

    while (currentFiber) {
      const name = getComponentName(currentFiber);
      const props = toProps(currentFiber.memoizedProps);
      let nextParentId = parentId;
      let nextDepth = depth;

      if (name) {
        const id = `${name}:${index}`;
        index += 1;
        snapshots.push({ id, name, props, depth, parentId });
        nextParentId = id;
        nextDepth = depth + 1;
      }

      visit(currentFiber.child, nextDepth, nextParentId);
      currentFiber = currentFiber.sibling ?? null;
    }
  }

  visit(current?.child, 0, null);
  return snapshots;
}

function getComponentName(fiber: FiberLike): string | null {
  const type = fiber.elementType ?? fiber.type;

  if (typeof type === 'function') {
    return type.displayName || type.name || 'Anonymous';
  }

  if (typeof type === 'object' && type && 'displayName' in type && typeof type.displayName === 'string') {
    return type.displayName;
  }

  return null;
}

function toProps(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}
```

**Step 4: Run tests**

Run: `npm run test -- src/fiber.test.ts`
Expected: PASS.

**Step 5: Commit**

Run:

```bash
git add src/types.ts src/fiber.ts src/fiber.test.ts
git commit -m "feat: collect component snapshots from fibers"
```

---

### Task 5: Prop Diff Cause Engine

**Files:**
- Create: `src/diff.ts`
- Create: `src/diff.test.ts`
- Modify: `src/types.ts`

**Step 1: Write failing tests**

Write `src/diff.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { diffSnapshots } from './diff';
import type { ComponentSnapshot } from './types';

const base: ComponentSnapshot = {
  id: 'App:0',
  name: 'App',
  props: {},
  depth: 0,
  parentId: null,
};

describe('diffSnapshots', () => {
  it('marks initial render', () => {
    expect(diffSnapshots([], [{ ...base }])).toEqual([
      { ...base, changedProps: [], cause: 'initial-render', renderCount: 1 },
    ]);
  });

  it('marks changed props', () => {
    const previous = [{ ...base, props: { count: 1, label: 'x' } }];
    const current = [{ ...base, props: { count: 2, label: 'x' } }];

    expect(diffSnapshots(previous, current)).toEqual([
      { ...base, props: { count: 2, label: 'x' }, changedProps: ['count'], cause: 'props-changed', renderCount: 2 },
    ]);
  });

  it('marks parent cascade when no own props changed', () => {
    const previous = [{ ...base, props: { count: 1 } }];
    const current = [{ ...base, props: { count: 1 } }];

    expect(diffSnapshots(previous, current)).toEqual([
      { ...base, props: { count: 1 }, changedProps: [], cause: 'parent-rendered', renderCount: 2 },
    ]);
  });
});
```

**Step 2: Run test to verify failure**

Run: `npm run test -- src/diff.test.ts`
Expected: FAIL because module missing.

**Step 3: Implement diff engine**

Modify `src/types.ts`:

```ts
export type ReactLensOptions = {
  enabled?: boolean;
  onStart?: () => void;
  onStop?: () => void;
};

export type CommitEvent = {
  rendererId: number;
  root: unknown;
  priorityLevel: unknown;
};

export type ComponentSnapshot = {
  id: string;
  name: string;
  props: Record<string, unknown>;
  depth: number;
  parentId: string | null;
};

export type RenderCause = 'initial-render' | 'props-changed' | 'parent-rendered';

export type RenderEvent = ComponentSnapshot & {
  changedProps: string[];
  cause: RenderCause;
  renderCount: number;
};
```

Write `src/diff.ts`:

```ts
import type { ComponentSnapshot, RenderEvent } from './types';

const renderCounts = new Map<string, number>();

export function diffSnapshots(previous: ComponentSnapshot[], current: ComponentSnapshot[]): RenderEvent[] {
  const previousById = new Map(previous.map((snapshot) => [snapshot.id, snapshot]));

  return current.map((snapshot) => {
    const previousSnapshot = previousById.get(snapshot.id);
    const changedProps = previousSnapshot ? getChangedProps(previousSnapshot.props, snapshot.props) : [];
    const renderCount = (renderCounts.get(snapshot.id) ?? 0) + 1;
    renderCounts.set(snapshot.id, renderCount);

    return {
      ...snapshot,
      changedProps,
      cause: !previousSnapshot ? 'initial-render' : changedProps.length > 0 ? 'props-changed' : 'parent-rendered',
      renderCount,
    };
  });
}

export function resetDiffStateForTests(): void {
  renderCounts.clear();
}

function getChangedProps(previous: Record<string, unknown>, current: Record<string, unknown>): string[] {
  const keys = new Set([...Object.keys(previous), ...Object.keys(current)]);
  return [...keys].filter((key) => !Object.is(previous[key], current[key])).sort();
}
```

**Step 4: Fix test isolation**

Modify `src/diff.test.ts` to reset state:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { diffSnapshots, resetDiffStateForTests } from './diff';
import type { ComponentSnapshot } from './types';

beforeEach(() => {
  resetDiffStateForTests();
});
```

Keep existing tests below imports.

**Step 5: Run tests**

Run: `npm run test -- src/diff.test.ts`
Expected: PASS.

**Step 6: Commit**

Run:

```bash
git add src/types.ts src/diff.ts src/diff.test.ts
git commit -m "feat: classify render causes from prop diffs"
```

---

### Task 6: Scanner Orchestration

**Files:**
- Create: `src/scanner.ts`
- Create: `src/scanner.test.ts`
- Modify: `src/lifecycle.ts`
- Modify: `src/types.ts`

**Step 1: Write failing scanner tests**

Write `src/scanner.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createScanner } from './scanner';

describe('createScanner', () => {
  beforeEach(() => {
    Reflect.deleteProperty(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__');
  });

  it('starts and stops commit subscription', () => {
    const hook = { onCommitFiberRoot: vi.fn() };
    Object.assign(window, { __REACT_DEVTOOLS_GLOBAL_HOOK__: hook });
    const scanner = createScanner({ onRenderEvents: vi.fn() });

    scanner.start();
    const wrapped = hook.onCommitFiberRoot;
    scanner.stop();

    expect(wrapped).not.toBe(hook.onCommitFiberRoot);
  });
});
```

**Step 2: Run test to verify failure**

Run: `npm run test -- src/scanner.test.ts`
Expected: FAIL because module missing.

**Step 3: Implement scanner**

Modify `src/types.ts`:

```ts
export type ReactLensOptions = {
  enabled?: boolean;
  onStart?: () => void;
  onStop?: () => void;
  onRenderEvents?: (events: RenderEvent[]) => void;
};
```

Keep existing exported types.

Write `src/scanner.ts`:

```ts
import { diffSnapshots } from './diff';
import { subscribeToCommits } from './devtools-hook';
import { collectRenderedFibers } from './fiber';
import type { ComponentSnapshot, ReactLensOptions } from './types';

export type Scanner = {
  start: () => void;
  stop: () => void;
};

export function createScanner(options: ReactLensOptions = {}): Scanner {
  let previous: ComponentSnapshot[] = [];
  let unsubscribe: (() => void) | null = null;

  return {
    start() {
      if (unsubscribe) {
        return;
      }

      unsubscribe = subscribeToCommits((commit) => {
        const current = collectRenderedFibers(commit.root);
        const events = diffSnapshots(previous, current);
        previous = current;
        options.onRenderEvents?.(events);
      });
    },
    stop() {
      unsubscribe?.();
      unsubscribe = null;
      previous = [];
    },
  };
}
```

**Step 4: Wire lifecycle to scanner**

Modify `src/lifecycle.ts`:

```ts
import { createScanner, type Scanner } from './scanner';
import type { ReactLensOptions } from './types';

let enabled = false;
let options: ReactLensOptions = {};
let scanner: Scanner | null = null;

export function configure(nextOptions: ReactLensOptions = {}): void {
  options = { ...options, ...nextOptions };

  if (enabled) {
    scanner?.stop();
    scanner = createScanner(options);
    scanner.start();
  }

  if (nextOptions.enabled === true) {
    enable();
  }

  if (nextOptions.enabled === false) {
    disable();
  }
}

export function enable(): void {
  if (enabled) {
    return;
  }

  enabled = true;
  scanner = createScanner(options);
  scanner.start();
  options.onStart?.();
}

export function disable(): void {
  if (!enabled) {
    return;
  }

  enabled = false;
  scanner?.stop();
  scanner = null;
  options.onStop?.();
}

export function isEnabled(): boolean {
  return enabled;
}

export function resetForTests(): void {
  scanner?.stop();
  scanner = null;
  enabled = false;
  options = {};
}
```

**Step 5: Run lifecycle and scanner tests**

Run: `npm run test -- src/lifecycle.test.ts src/scanner.test.ts`
Expected: PASS.

**Step 6: Run all checks**

Run: `npm run typecheck && npm run test`
Expected: PASS.

**Step 7: Commit**

Run:

```bash
git add src/types.ts src/scanner.ts src/scanner.test.ts src/lifecycle.ts
git commit -m "feat: connect sdk lifecycle to scanner"
```

---

### Task 7: Overlay UI

**Files:**
- Create: `src/overlay.tsx`
- Create: `src/overlay.css`
- Create: `src/overlay.test.tsx`
- Modify: `src/scanner.ts`
- Modify: `src/types.ts`

**Step 1: Write failing overlay test**

Write `src/overlay.test.tsx`:

```tsx
import { describe, expect, it } from 'vitest';
import { hideOverlay, showOverlay, updateOverlay } from './overlay';
import type { RenderEvent } from './types';

describe('overlay', () => {
  it('renders component events and removes root on hide', () => {
    const event: RenderEvent = {
      id: 'App:0',
      name: 'App',
      props: { count: 1 },
      depth: 0,
      parentId: null,
      changedProps: ['count'],
      cause: 'props-changed',
      renderCount: 2,
    };

    showOverlay();
    updateOverlay([event]);

    expect(document.body.textContent).toContain('App');
    expect(document.body.textContent).toContain('props-changed');
    expect(document.body.textContent).toContain('count');

    hideOverlay();

    expect(document.getElementById('react-lens-root')).toBeNull();
  });
});
```

**Step 2: Run test to verify failure**

Run: `npm run test -- src/overlay.test.tsx`
Expected: FAIL because overlay module missing.

**Step 3: Implement overlay**

Write `src/overlay.tsx`:

```tsx
import { createRoot, type Root } from 'react-dom/client';
import type { RenderEvent } from './types';
import './overlay.css';

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let latestEvents: RenderEvent[] = [];

export function showOverlay(): void {
  if (container) {
    return;
  }

  container = document.createElement('div');
  container.id = 'react-lens-root';
  document.body.appendChild(container);
  root = createRoot(container);
  render();
}

export function updateOverlay(events: RenderEvent[]): void {
  latestEvents = events;
  render();
}

export function hideOverlay(): void {
  root?.unmount();
  root = null;
  container?.remove();
  container = null;
  latestEvents = [];
}

function render(): void {
  root?.render(<Overlay events={latestEvents} />);
}

function Overlay({ events }: { events: RenderEvent[] }) {
  return (
    <section className="react-lens-panel" aria-label="React Lens render causes">
      <header className="react-lens-header">React Lens</header>
      <div className="react-lens-list">
        {events.map((event) => (
          <div className="react-lens-row" key={event.id} style={{ paddingLeft: 8 + event.depth * 14 }}>
            <span className="react-lens-name">{event.name}</span>
            <span className="react-lens-cause">{event.cause}</span>
            <span className="react-lens-count">#{event.renderCount}</span>
            {event.changedProps.length > 0 ? <span className="react-lens-props">{event.changedProps.join(', ')}</span> : null}
          </div>
        ))}
      </div>
    </section>
  );
}
```

Write `src/overlay.css`:

```css
#react-lens-root {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483647;
  font-family: ui-sans-serif, system-ui, sans-serif;
}

.react-lens-panel {
  width: 360px;
  max-height: 420px;
  overflow: auto;
  color: #f8fafc;
  background: rgba(15, 23, 42, 0.94);
  border: 1px solid rgba(148, 163, 184, 0.35);
  border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);
}

.react-lens-header {
  padding: 10px 12px;
  font-size: 12px;
  font-weight: 700;
  border-bottom: 1px solid rgba(148, 163, 184, 0.25);
}

.react-lens-row {
  display: flex;
  gap: 8px;
  align-items: center;
  padding-block: 7px;
  padding-right: 8px;
  font-size: 12px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.12);
}

.react-lens-name {
  min-width: 0;
  overflow: hidden;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-cause,
.react-lens-count,
.react-lens-props {
  flex: none;
  padding: 2px 6px;
  color: #bae6fd;
  background: rgba(14, 165, 233, 0.18);
  border-radius: 999px;
}

.react-lens-props {
  color: #fde68a;
  background: rgba(245, 158, 11, 0.18);
}
```

**Step 4: Wire overlay into scanner lifecycle**

Modify `src/scanner.ts`:

```ts
import { diffSnapshots } from './diff';
import { subscribeToCommits } from './devtools-hook';
import { collectRenderedFibers } from './fiber';
import { hideOverlay, showOverlay, updateOverlay } from './overlay';
import type { ComponentSnapshot, ReactLensOptions } from './types';

export type Scanner = {
  start: () => void;
  stop: () => void;
};

export function createScanner(options: ReactLensOptions = {}): Scanner {
  let previous: ComponentSnapshot[] = [];
  let unsubscribe: (() => void) | null = null;

  return {
    start() {
      if (unsubscribe) {
        return;
      }

      showOverlay();
      unsubscribe = subscribeToCommits((commit) => {
        const current = collectRenderedFibers(commit.root);
        const events = diffSnapshots(previous, current);
        previous = current;
        updateOverlay(events);
        options.onRenderEvents?.(events);
      });
    },
    stop() {
      unsubscribe?.();
      unsubscribe = null;
      previous = [];
      hideOverlay();
    },
  };
}
```

**Step 5: Run tests**

Run: `npm run test -- src/overlay.test.tsx src/scanner.test.ts`
Expected: PASS.

**Step 6: Run all checks**

Run: `npm run typecheck && npm run test && npm run build`
Expected: PASS.

**Step 7: Commit**

Run:

```bash
git add src/overlay.tsx src/overlay.css src/overlay.test.tsx src/scanner.ts src/types.ts
git commit -m "feat: show render causes in overlay"
```

---

### Task 8: Auto-Start Import Entry

**Files:**
- Create: `src/auto.ts`
- Modify: `package.json`
- Modify: `README.md`

**Step 1: Write auto entry**

Write `src/auto.ts`:

```ts
import { enable } from './lifecycle';

enable();

export { configure, disable, enable, isEnabled } from './lifecycle';
export type { ReactLensOptions } from './types';
```

**Step 2: Add package export**

Modify `package.json` exports:

```json
"exports": {
  ".": {
    "types": "./dist/index.d.ts",
    "import": "./dist/index.js",
    "require": "./dist/index.cjs"
  },
  "./auto": {
    "types": "./dist/auto.d.ts",
    "import": "./dist/auto.js",
    "require": "./dist/auto.cjs"
  }
}
```

Adjust Vite lib entry:

```ts
entry: {
  index: 'src/index.ts',
  auto: 'src/auto.ts',
},
```

Adjust fileName:

```ts
fileName: (format, entryName) => `${entryName}.${format === 'es' ? 'js' : 'cjs'}`,
```

**Step 3: Document usage**

Update `README.md`:

```md
# React Lens

Runtime React render scanner focused on why components re-render.

## Usage

Auto-start:

```ts
import 'react-lens/auto';
```

Manual control:

```ts
import { configure, disable, enable, isEnabled } from 'react-lens';

configure({ enabled: false });
enable();
disable();
console.log(isEnabled());
```
```

**Step 4: Run checks**

Run: `npm run typecheck && npm run test && npm run build`
Expected: PASS.

**Step 5: Commit**

Run:

```bash
git add src/auto.ts package.json vite.config.ts README.md
git commit -m "feat: add auto start entry"
```

---

### Task 9: Manual Smoke Example

**Files:**
- Create: `examples/basic/package.json`
- Create: `examples/basic/index.html`
- Create: `examples/basic/src/App.tsx`
- Create: `examples/basic/src/main.tsx`
- Create: `examples/basic/vite.config.ts`
- Modify: `README.md`

**Step 1: Create example app package**

Write `examples/basic/package.json`:

```json
{
  "name": "react-lens-basic-example",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite"
  },
  "dependencies": {
    "@vitejs/plugin-react": "latest",
    "vite": "latest",
    "typescript": "latest",
    "react": "latest",
    "react-dom": "latest",
    "react-lens": "file:../.."
  },
  "devDependencies": {}
}
```

**Step 2: Create example files**

Write `examples/basic/index.html`:

```html
<div id="root"></div>
<script type="module" src="/src/main.tsx"></script>
```

Write `examples/basic/vite.config.ts`:

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [react()] });
```

Write `examples/basic/src/App.tsx`:

```tsx
import { disable, enable, isEnabled } from 'react-lens';
import { useState } from 'react';

function Child({ count }: { count: number }) {
  return <p>Child count: {count}</p>;
}

export function App() {
  const [count, setCount] = useState(0);
  const [lensEnabled, setLensEnabled] = useState(isEnabled());

  function toggleLens() {
    if (isEnabled()) {
      disable();
    } else {
      enable();
    }

    setLensEnabled(isEnabled());
  }

  return (
    <main>
      <button onClick={() => setCount((value) => value + 1)}>Increment</button>
      <button onClick={toggleLens}>{lensEnabled ? 'Disable' : 'Enable'} React Lens</button>
      <Child count={count} />
    </main>
  );
}
```

Write `examples/basic/src/main.tsx`:

```tsx
import 'react-lens/auto';
import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
```

**Step 3: Document smoke test**

Add to `README.md`:

```md
## Smoke Test

```sh
npm run build
cd examples/basic
npm install
npm run dev
```

Open app, click Increment, confirm overlay shows `Child` with `count` prop change.
```

**Step 4: Run root checks**

Run: `npm run typecheck && npm run test && npm run build`
Expected: PASS.

**Step 5: Commit**

Run:

```bash
git add examples README.md
git commit -m "docs: add basic smoke example"
```

---

### Task 10: Final Verification

**Files:**
- Modify only if verification reveals issues.

**Step 1: Run full checks**

Run: `npm run typecheck && npm run test && npm run build`
Expected: PASS.

**Step 2: Run package contents check**

Run: `npm pack --dry-run`
Expected: package includes `dist`, `README.md`, `package.json`; excludes `node_modules`.

**Step 3: Record known MVP limits**

Update `README.md` with:

```md
## MVP Limits

- Best-effort prop diff only.
- State and context causes are not exact yet.
- React Fiber internals can change across React versions.
- Function prop changes show identity change, not creation source.
```

**Step 4: Run final checks again**

Run: `npm run typecheck && npm run test && npm run build`
Expected: PASS.

**Step 5: Commit**

Run:

```bash
git add README.md
git commit -m "docs: document mvp limits"
```
