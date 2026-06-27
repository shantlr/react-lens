import type { ComponentSnapshot } from './types';

type FiberLike = {
  type?: unknown;
  elementType?: unknown;
  memoizedProps?: unknown;
  stateNode?: unknown;
  alternate?: FiberLike | null;
  flags?: number;
  subtreeFlags?: number;
  actualDuration?: number;
  _debugSource?: ComponentSourceLike | null;
  _debugOwner?: FiberLike | null;
  child?: FiberLike | null;
  sibling?: FiberLike | null;
};

type ComponentSourceLike = {
  fileName?: string;
  lineNumber?: number;
  columnNumber?: number;
};

type RootLike = {
  current?: (FiberLike & { stateNode?: { containerInfo?: Element } }) | null;
};

export type FiberCollection = {
  snapshots: ComponentSnapshot[];
  skippedLensRoot: boolean;
};

export function collectRenderedFibers(root: unknown): ComponentSnapshot[] {
  return collectRenderedFiberSnapshot(root).snapshots;
}

export function collectRenderedFiberSnapshot(root: unknown): FiberCollection {
  const current = (root as RootLike | null)?.current;

  if (current?.stateNode?.containerInfo?.closest('#react-lens-root')) {
    return { snapshots: [], skippedLensRoot: true };
  }

  const snapshots: ComponentSnapshot[] = [];
  let index = 0;

  function visit(fiber: FiberLike | null | undefined, depth: number, parentId: string | null): void {
    let currentFiber = fiber;

    while (currentFiber) {
      if (!shouldVisitFiber(currentFiber)) {
        currentFiber = currentFiber.sibling ?? null;
        continue;
      }

      const name = getComponentName(currentFiber);
      let nextParentId = parentId;
      let nextDepth = depth;

      if (name) {
        const domElement = findNearestDomElement(currentFiber.child);

        if (domElement?.closest('#react-lens-root')) {
          currentFiber = currentFiber.sibling ?? null;
          continue;
        }

        const id = `${name}:${index}`;
        index += 1;
        snapshots.push({
          id,
          name,
          props: toProps(currentFiber.memoizedProps),
          depth,
          parentId,
          ...(typeof currentFiber.actualDuration === 'number' ? { actualDuration: currentFiber.actualDuration } : {}),
          fiber: currentFiber,
          ownerStack: getOwnerStack(currentFiber),
          ...(currentFiber._debugSource ? { source: currentFiber._debugSource } : {}),
          ...(domElement ? { domRect: getStoredRect(domElement), domSelector: getDomSelector(domElement) } : {}),
        });
        nextParentId = id;
        nextDepth = depth + 1;
      }

      visit(currentFiber.child, nextDepth, nextParentId);
      currentFiber = currentFiber.sibling ?? null;
    }
  }

  visit(current?.child, 0, null);
  return { snapshots, skippedLensRoot: false };
}

function getStoredRect(element: Element): ComponentSnapshot['domRect'] {
  const rect = element.getBoundingClientRect();
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, x: rect.left, y: rect.top, width: rect.width, height: rect.height };
}

export function findNearestDomElementFromFiber(fiber: unknown): Element | undefined {
  return findNearestDomElement((fiber as FiberLike | null | undefined)?.child);
}

function shouldVisitFiber(fiber: FiberLike): boolean {
  if (!fiber.alternate) {
    return true;
  }

  return Boolean(fiber.flags || fiber.subtreeFlags || fiber.actualDuration);
}

function getOwnerStack(fiber: FiberLike): string[] {
  const owners: string[] = [];
  let owner = fiber._debugOwner;

  while (owner && owners.length < 8) {
    const name = getComponentName(owner);

    if (name) {
      owners.push(name);
    }

    owner = owner._debugOwner;
  }

  return owners;
}

function getDomSelector(element: Element): string {
  const tag = element.tagName.toLowerCase();
  const id = element.id ? `#${element.id}` : '';
  const className = Array.from(element.classList).slice(0, 3).map((name) => `.${name}`).join('');
  return `${tag}${id}${className}`;
}

function getComponentName(fiber: FiberLike): string | null {
  const type = fiber.elementType ?? fiber.type;

  if (typeof type === 'function') {
    const component = type as Function & { displayName?: string };
    return component.displayName || component.name || 'Anonymous';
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

function findNearestDomElement(fiber: FiberLike | null | undefined): Element | undefined {
  let currentFiber = fiber;

  while (currentFiber) {
    if (currentFiber.stateNode instanceof Element) {
      return currentFiber.stateNode;
    }

    const childElement = findNearestDomElement(currentFiber.child);

    if (childElement) {
      return childElement;
    }

    currentFiber = currentFiber.sibling ?? null;
  }

  return undefined;
}
