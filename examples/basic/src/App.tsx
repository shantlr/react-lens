import { useState } from 'react';
import { disable, enable, isEnabled } from 'react-lens';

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
