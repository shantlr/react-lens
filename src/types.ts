export type ReactLensOptions = {
  enabled?: boolean;
  onStart?: () => void;
  onStop?: () => void;
  onRenderEvents?: (events: RenderEvent[]) => void;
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
  actualDuration?: number;
  fiber?: unknown;
  domRect?: StoredDomRect;
  source?: ComponentSource;
  ownerStack: string[];
  domSelector?: string;
};

export type StoredDomRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ComponentSource = {
  fileName?: string;
  lineNumber?: number;
  columnNumber?: number;
};

export type RenderCause = 'initial-render' | 'props-changed' | 'parent-rendered';

export type PropChange = {
  name: string;
  previous: unknown;
  current: unknown;
};

export type RenderEvent = ComponentSnapshot & {
  changedProps: string[];
  propChanges?: PropChange[];
  cause: RenderCause;
  renderCount: number;
};
