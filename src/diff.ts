import type { ComponentSnapshot, RenderEvent } from './types';

const renderCounts = new Map<string, number>();

export function diffSnapshots(previous: ComponentSnapshot[], current: ComponentSnapshot[]): RenderEvent[] {
  const previousById = new Map(previous.map((snapshot) => [snapshot.id, snapshot]));
  const events: RenderEvent[] = [];

  for (const snapshot of current) {
    const previousSnapshot = previousById.get(snapshot.id);

    if (!previousSnapshot) {
      continue;
    }

    const propChanges = getPropChanges(previousSnapshot.props, snapshot.props);
    const changedProps = propChanges.map((change) => change.name);

    if (changedProps.length === 0) {
      continue;
    }

    const renderCount = (renderCounts.get(snapshot.id) ?? 0) + 1;
    renderCounts.set(snapshot.id, renderCount);

    events.push({
      ...snapshot,
      changedProps,
      propChanges,
      cause: 'props-changed',
      renderCount,
    });
  }

  return events;
}

export function resetDiffStateForTests(): void {
  renderCounts.clear();
}

function getPropChanges(previous: Record<string, unknown>, current: Record<string, unknown>): NonNullable<RenderEvent['propChanges']> {
  const keys = new Set([...Object.keys(previous), ...Object.keys(current)]);
  return [...keys]
    .filter((key) => !Object.is(previous[key], current[key]))
    .sort()
    .map((name) => ({ name, previous: previous[name], current: current[name] }));
}
