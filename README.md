# React Lens

Runtime React render scanner focused on why components re-render.

## Usage

Install:

```sh
pnpm add -D react-lens
```

Auto-start from app entry:

```ts
import 'react-lens/auto';
```

Manual start/stop:

```ts
import { configure, disable, enable, isEnabled } from 'react-lens';

enable();
disable();
console.log(isEnabled());
```

Start disabled, enable later:

```ts
import { configure, enable } from 'react-lens';

configure({ enabled: false });

if (new URLSearchParams(location.search).has('lens')) {
  enable();
}
```

Observe render events:

```ts
import { configure } from 'react-lens';

configure({
  enabled: true,
  onRenderEvents(events) {
    console.table(
      events.map((event) => ({
        component: event.name,
        cause: event.cause,
        changedProps: event.changedProps.join(', '),
        renders: event.renderCount,
      })),
    );
  },
});
```

Typical Vite/React entry:

```tsx
import 'react-lens/auto';
import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
```

Overlay shows:

- hot components by render count over the last 2 seconds
- component name
- render count
- cause: `initial-render` or `props-changed`
- changed prop names
- source file/line when React exposes debug metadata
- owner stack when React exposes debug metadata
- nearest DOM selector fallback

Overlay controls:

- drag header to move overlay; it snaps to nearest viewport edge
- expanded and dragged panels stay clamped inside viewport
- click `settings` to control devtool behavior
- toggle `Highlight DOM renders` to flash nearest DOM element for tracked changes
- click `tracking` / `paused` toggle to pause or resume render tracking
- paused mode keeps overlay visible but stops collecting commits
- click `expand` to show full recent change history
- expanded mode shows a commit timeline and right-side flamegraph-style detail pane
- click a commit to inspect its components and changed props
- expanded mode shows source, owner, DOM, and changed prop chips
- history keeps latest 5000 changes
- expanded commit history is virtualized for performance

## Smoke Test

```sh
pnpm build
cd examples/basic
pnpm install
pnpm dev
```

Open app, click Increment, confirm overlay shows `Child` with `count` prop change.

## MVP Limits

- Best-effort prop diff only.
- State, context, and unchanged-prop renders are not reported yet.
- React Fiber internals can change across React versions.
- Function prop changes show identity change, not creation source.
