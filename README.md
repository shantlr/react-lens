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
