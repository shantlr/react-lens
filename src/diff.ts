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
    const hookChanges = snapshot.hookChanges ?? [];
    const hookChangesProp = hookChanges.length > 0 ? { hookChanges } : {};

    if (changedProps.length === 0 && hookChanges.length === 0) {
      continue;
    }

    const renderCount = (renderCounts.get(snapshot.id) ?? 0) + 1;
    renderCounts.set(snapshot.id, renderCount);

    events.push({
      ...snapshot,
      changedProps,
      propChanges,
      ...hookChangesProp,
      cause: getRenderCause(changedProps, hookChanges),
      renderCount,
    });
  }

  return events;
}

function getRenderCause(changedProps: string[], hookChanges: NonNullable<RenderEvent['hookChanges']>): RenderEvent['cause'] {
  if (changedProps.length > 0) {
    return 'props-changed';
  }

  if (hookChanges.some((change) => change.kind === 'external-store')) {
    return 'external-store-changed';
  }

  return 'state-changed';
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
