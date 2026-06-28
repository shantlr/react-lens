import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { highlightRenderEvent } from './highlight';
import type { RenderEvent } from './types';

type OverlayState = {
  batches: ChangeBatch[];
  userEvents: UserEvent[];
  trackingEnabled: boolean;
  highlightEnabled: boolean;
  onTrackingChange?: (enabled: boolean) => void;
  onHighlightChange?: (enabled: boolean) => void;
};

type ChangeBatch = {
  sequence: number;
  time: string;
  timestamp: number;
  changes: RenderEvent[];
  action?: UserAction;
};

type UserAction = {
  label: string;
  selector: string;
  timestamp: number;
};

type UserEventKind = 'click' | 'focus' | 'blur';

type UserEvent = UserAction & {
  id: string;
  sequence: number;
  kind: UserEventKind;
  time: string;
};

type LogItem =
  | { id: string; kind: 'commit'; timestamp: number; time: string; batch: ChangeBatch }
  | { id: string; kind: 'user-event'; timestamp: number; time: string; event: UserEvent };

type OverlaySize = 's' | 'm' | 'l';

type RenderTreeNode = RenderEvent & { children: RenderTreeNode[]; totalDuration: number };

type TreeLayoutNode = {
  change: RenderTreeNode;
  x: number;
  y: number;
  width: number;
};

const MAX_CHANGES = 5000;
const MAX_USER_EVENTS = 1000;
const OVERLAY_MARGIN = 16;
const ACTION_WINDOW_MS = 3000;
const TREE_GAP = 6;
const TREE_MIN_NODE_WIDTH = 64;
const VIRTUAL_COMMIT_ESTIMATE = 42;
const VIRTUAL_OVERSCAN = 6;

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let sequence = 0;
let eventSequence = 0;
let renderFrame: number | null = null;
let lastUserAction: UserAction | null = null;
let removeActionListener: (() => void) | null = null;
let overlayState: OverlayState = {
  batches: [],
  userEvents: [],
  trackingEnabled: true,
  highlightEnabled: true,
};

export function showOverlay(options: Pick<OverlayState, 'trackingEnabled' | 'highlightEnabled' | 'onTrackingChange' | 'onHighlightChange'>): void {
  overlayState = { ...overlayState, ...options };

  if (typeof document === 'undefined' || container) {
    scheduleRender();
    return;
  }

  ensureStyles();
  ensureActionListener();
  container = document.createElement('div');
  container.id = 'react-lens-root';
  document.body.appendChild(container);
  root = createRoot(container);
  scheduleRender();
}

export function updateOverlay(events: RenderEvent[]): void {
  if (events.length === 0) {
    return;
  }

  const batch = { sequence: ++sequence, time: formatTime(), timestamp: Date.now(), changes: events, action: consumeRecentUserAction() };
  overlayState = { ...overlayState, batches: trimBatches([batch, ...overlayState.batches]) };
  scheduleRender();
}

export function clearOverlayHistory(): void {
  sequence = 0;
  eventSequence = 0;
  overlayState = { ...overlayState, batches: [], userEvents: [] };
  scheduleRender();
}

export function updateOverlayTracking(enabled: boolean): void {
  if (overlayState.trackingEnabled === enabled) {
    return;
  }

  overlayState = { ...overlayState, trackingEnabled: enabled };
  scheduleRender();
}

export function updateOverlayHighlight(enabled: boolean): void {
  if (overlayState.highlightEnabled === enabled) {
    return;
  }

  overlayState = { ...overlayState, highlightEnabled: enabled };
  scheduleRender();
}

export function hideOverlay(): void {
  if (renderFrame !== null) {
    cancelAnimationFrame(renderFrame);
    renderFrame = null;
  }

  root?.unmount();
  root = null;
  container?.remove();
  container = null;
  overlayState = { batches: [], userEvents: [], trackingEnabled: true, highlightEnabled: true };
  sequence = 0;
  eventSequence = 0;
  lastUserAction = null;
  removeActionListener?.();
  removeActionListener = null;
}

function render(): void {
  root?.render(<Overlay {...overlayState} />);
}

function scheduleRender(): void {
  if (renderFrame !== null) {
    return;
  }

  renderFrame = requestAnimationFrame(() => {
    renderFrame = null;
    render();
  });
}

function ensureStyles(): void {
  if (document.getElementById('react-lens-styles')) {
    return;
  }

  const style = document.createElement('style');
  style.id = 'react-lens-styles';
  style.textContent = styles;
  document.head.appendChild(style);
}

function ensureActionListener(): void {
  if (typeof document === 'undefined' || removeActionListener) {
    return;
  }

  function onClick(event: MouseEvent) {
    const target = event.target instanceof Element ? event.target : null;

    if (!target || target.closest('#react-lens-root')) {
      return;
    }

    const action = {
      label: getActionLabel(target),
      selector: getElementSelector(target),
      timestamp: Date.now(),
    };
    lastUserAction = action;
    addUserEvent('click', action.label, action.selector, action.timestamp);
  }

  function onFocus() {
    addUserEvent('focus', 'window focus', 'window', Date.now());
  }

  function onBlur() {
    addUserEvent('blur', 'window blur', 'window', Date.now());
  }

  document.addEventListener('click', onClick, true);
  window.addEventListener('focus', onFocus);
  window.addEventListener('blur', onBlur);
  removeActionListener = () => {
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('blur', onBlur);
  };
}

function addUserEvent(kind: UserEventKind, label: string, selector: string, timestamp: number): void {
  const userEvent = { id: `event:${++eventSequence}`, sequence: eventSequence, kind, label, selector, timestamp, time: formatTime(timestamp) };
  overlayState = { ...overlayState, userEvents: [userEvent, ...overlayState.userEvents].slice(0, MAX_USER_EVENTS) };
  scheduleRender();
}

function consumeRecentUserAction(): UserAction | undefined {
  if (!lastUserAction || Date.now() - lastUserAction.timestamp > ACTION_WINDOW_MS) {
    return undefined;
  }

  const action = lastUserAction;
  lastUserAction = null;
  return action;
}

function formatTime(timestamp = Date.now()): string {
  return new Date(timestamp).toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' });
}

function trimBatches(batches: ChangeBatch[]): ChangeBatch[] {
  let changeCount = 0;
  const trimmed: ChangeBatch[] = [];

  for (const batch of batches) {
    if (changeCount >= MAX_CHANGES) {
      break;
    }

    trimmed.push(batch);
    changeCount += batch.changes.length;
  }

  return trimmed;
}

function getActionLabel(element: Element): string {
  const text = element.textContent?.trim().replace(/\s+/g, ' ');
  const ariaLabel = element.getAttribute('aria-label');
  const label = ariaLabel || (text && text.length <= 40 ? text : null) || element.getAttribute('title');

  return label ? `click ${label}` : `click ${element.tagName.toLowerCase()}`;
}

function getElementSelector(element: Element): string {
  const tag = element.tagName.toLowerCase();
  const id = element.id ? `#${element.id}` : '';
  const className = Array.from(element.classList).slice(0, 2).map((name) => `.${name}`).join('');
  return `${tag}${id}${className}`;
}

function getNextSize(size: OverlaySize): OverlaySize {
  if (size === 's') {
    return 'm';
  }

  if (size === 'm') {
    return 'l';
  }

  return 's';
}

function Overlay({ batches, userEvents, trackingEnabled, highlightEnabled, onTrackingChange, onHighlightChange }: OverlayState) {
  const dragRef = useDraggableOverlay();
  const [expanded, setExpanded] = useState(false);
  const [size, setSize] = useState<OverlaySize>('m');
  const [showMounts, setShowMounts] = useState(true);
  const [showExternalStoreRenders, setShowExternalStoreRenders] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [rangeAnchorId, setRangeAnchorId] = useState<string | null>(null);
  const [rangeEndId, setRangeEndId] = useState<string | null>(null);
  const [rangeCopyState, setRangeCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const rangeAnchorRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const [displayedBatches, setDisplayedBatches] = useState(batches);
  const isScrolledAwayFromTop = expanded && scrollTop > 8;
  const listBatches = expanded ? displayedBatches : batches;
  const logItems = getLogItems(listBatches, userEvents);
  const rowVirtualizer = useVirtualizer({
    count: expanded ? logItems.length : Math.min(logItems.length, 6),
    getScrollElement: () => expanded ? timelineRef.current : listRef.current,
    estimateSize: () => VIRTUAL_COMMIT_ESTIMATE,
    initialRect: { height: 680, width: 620 },
    observeElementRect: (_element, callback) => {
      callback({ height: 680, width: 620 });
      return () => {};
    },
    overscan: VIRTUAL_OVERSCAN,
  });
  const virtualItems = rowVirtualizer.getVirtualItems();
  const visibleItems = expanded ? virtualItems.map((item) => logItems[item.index]) : logItems.slice(0, 6);
  const selectedItem = selectedLogId === null ? null : logItems.find((item) => item.id === selectedLogId) ?? null;
  const selectedBatch = selectedItem?.kind === 'commit' ? selectedItem.batch : null;
  const selectedUserEvent = selectedItem?.kind === 'user-event' ? selectedItem.event : null;
  const selectedRangeItems = getSelectedRangeItems(logItems, rangeAnchorId, rangeEndId);

  useEffect(() => {
    clampOverlayToViewport();
  }, [batches.length, expanded, settingsOpen, selectedLogId, size]);

  useEffect(() => {
    if (!isScrolledAwayFromTop) {
      setDisplayedBatches(batches);
    }
  }, [batches, isScrolledAwayFromTop]);

  function selectLogItem(item: LogItem, event: ReactMouseEvent<HTMLButtonElement>) {
    setSelectedLogId(item.id);
    setRangeCopyState('idle');

    if (event.shiftKey && rangeAnchorRef.current) {
      setRangeAnchorId(rangeAnchorRef.current);
      setRangeEndId(item.id);
      return;
    }

    rangeAnchorRef.current = item.id;
    setRangeAnchorId(item.id);
    setRangeEndId(item.id);
  }

  async function copyRangeExport() {
    try {
      await navigator.clipboard.writeText(getRangeExport(selectedRangeItems, showExternalStoreRenders));
      setRangeCopyState('copied');
    } catch {
      setRangeCopyState('failed');
    }
  }

  return (
    <section className={`react-lens-panel react-lens-size-${size} ${expanded ? 'react-lens-panel-expanded' : ''}`} aria-label="React Lens render causes">
      <header className="react-lens-header" ref={dragRef} title="Drag React Lens">
        <span className="react-lens-title">React Lens</span>
        <div className="react-lens-actions">
          <button className="react-lens-toggle" type="button" onClick={() => setSettingsOpen(!settingsOpen)}>
            settings
          </button>
          <button className="react-lens-toggle" type="button" onClick={() => setSize(getNextSize(size))}>
            size {size}
          </button>
          <button className="react-lens-toggle" type="button" onClick={() => {
            setDisplayedBatches(batches);
            setExpanded(!expanded);
          }}>
            {expanded ? 'compact' : `expand ${logItems.length}`}
          </button>
          <button
            className={`react-lens-toggle ${trackingEnabled ? 'react-lens-toggle-on' : 'react-lens-toggle-off'}`}
            type="button"
            onClick={() => onTrackingChange?.(!trackingEnabled)}
          >
            {trackingEnabled ? 'tracking' : 'paused'}
          </button>
        </div>
      </header>
      {settingsOpen ? (
        <div className="react-lens-settings" onMouseDown={(event) => event.stopPropagation()}>
          <label className="react-lens-setting-row">
            <span>
              <strong>Highlight DOM renders</strong>
              <small>Flash nearest host element when component changes</small>
            </span>
            <button
              className={`react-lens-switch ${highlightEnabled ? 'react-lens-switch-on' : ''}`}
              type="button"
              aria-pressed={highlightEnabled}
              onClick={() => onHighlightChange?.(!highlightEnabled)}
            >
              {highlightEnabled ? 'on' : 'off'}
            </button>
          </label>
          <label className="react-lens-setting-row">
            <span>
              <strong>External store renders</strong>
              <small>Show noisy useSyncExternalStore snapshot updates</small>
            </span>
            <button
              className={`react-lens-switch ${showExternalStoreRenders ? 'react-lens-switch-on' : ''}`}
              type="button"
              aria-pressed={showExternalStoreRenders}
              onClick={() => setShowExternalStoreRenders(!showExternalStoreRenders)}
            >
              {showExternalStoreRenders ? 'on' : 'off'}
            </button>
          </label>
        </div>
      ) : null}
      <div ref={listRef} className="react-lens-list" onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
        {logItems.length === 0 ? (
          <div className="react-lens-empty">{trackingEnabled ? 'Waiting for React commit' : 'Tracking paused'}</div>
        ) : null}
        {expanded ? (
            <div className="react-lens-profiler">
              <div className="react-lens-commit-timeline" ref={timelineRef} onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
                <div className="react-lens-commit-toolbar">
                  <button className="react-lens-toolbar-button" type="button" onClick={clearOverlayHistory}>Clear</button>
                  <button className="react-lens-toolbar-button" type="button" onClick={() => setShowMounts(!showMounts)}>
                    {showMounts ? 'mount + rerender' : 'rerender only'}
                  </button>
                  <button className="react-lens-toolbar-button" type="button" disabled={selectedRangeItems.length === 0} onClick={copyRangeExport}>
                    {rangeCopyState === 'copied' ? 'Copied range' : rangeCopyState === 'failed' ? 'Copy failed' : `Copy range ${selectedRangeItems.length}`}
                  </button>
                </div>
                <div className="react-lens-virtual-space" style={{ height: rowVirtualizer.getTotalSize() }}>
                {visibleItems.map((item, index) => {
                  const virtualItem = virtualItems[index];
                  const isSelected = selectedLogId === item.id;
                  const isRangeSelected = selectedRangeItems.some((selected) => selected.id === item.id);

                  return (
                    <button
                      className={`react-lens-row react-lens-commit-button ${isSelected ? 'react-lens-commit-selected' : ''} ${isRangeSelected ? 'react-lens-range-selected' : ''}`}
                      data-index={virtualItem?.index}
                      key={item.id}
                      style={virtualItem ? { transform: `translateY(${virtualItem.start}px)` } : undefined}
                      type="button"
                      onClick={(event) => selectLogItem(item, event)}
                    >
                      {item.kind === 'commit' ? (
                        <>
                          <span className="react-lens-batch-title">Commit #{item.batch.sequence}</span>
                          <span className="react-lens-count">{getVisibleChanges(item.batch, showMounts, showExternalStoreRenders).length}</span>
                          {item.batch.action ? <span className="react-lens-action-dot" title={`${item.batch.action.label} · ${item.batch.action.selector}`}>action</span> : null}
                        </>
                      ) : (
                        <>
                          <span className="react-lens-batch-title">{item.event.label}</span>
                          <span className="react-lens-action-dot">{item.event.kind}</span>
                        </>
                      )}
                      <span className="react-lens-time">{item.time}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <CommitDetails batch={selectedBatch} userEvent={selectedUserEvent} showMounts={showMounts} showExternalStoreRenders={showExternalStoreRenders} />
          </div>
        ) : (
          <>
            {visibleItems.map((item) => (
              <article className="react-lens-row" key={item.id}>
                <div className="react-lens-batch-main">
                  <span className="react-lens-batch-title">{item.kind === 'commit' ? `Commit #${item.batch.sequence}` : item.event.label}</span>
                  <span className="react-lens-count">{item.kind === 'commit' ? `${getBatchPreviewChanges(item.batch, showExternalStoreRenders).length} components` : item.event.kind}</span>
                  <span className="react-lens-time">{item.time}</span>
                </div>
                {item.kind === 'commit' ? (
                  <div className="react-lens-components">
                    {getBatchPreviewChanges(item.batch, showExternalStoreRenders).slice(0, 4).map((change) => <ComponentMini change={change} key={`${item.batch.sequence}:${change.id}`} />)}
                    {getBatchPreviewChanges(item.batch, showExternalStoreRenders).length > 4 ? <div className="react-lens-more-inline">+{getBatchPreviewChanges(item.batch, showExternalStoreRenders).length - 4} more components</div> : null}
                  </div>
                ) : null}
              </article>
            ))}
            {logItems.length > visibleItems.length ? <div className="react-lens-more">+{logItems.length - visibleItems.length} older {userEvents.length > 0 ? 'items' : 'commits'}</div> : null}
          </>
        )}
      </div>
    </section>
  );
}

function ComponentMini({ change }: { change: RenderEvent }) {
  return (
    <div className="react-lens-component" style={{ marginLeft: change.depth * 10 }}>
      <div className="react-lens-row-main">
        <span className="react-lens-name" title={change.name}>{change.name}</span>
        <span className={`react-lens-cause react-lens-cause-${change.cause}`}>{change.cause}</span>
        {change.changedProps.slice(0, 2).map((prop) => <span className="react-lens-prop" key={prop}>{prop}</span>)}
        {change.hookChanges?.slice(0, 2).map((hook) => <span className="react-lens-prop" key={`${hook.kind}:${hook.index}`}>{formatHookChangeLabel(hook)}</span>)}
        <span className="react-lens-count">seen x{change.renderCount}</span>
      </div>
    </div>
  );
}

function CommitDetails({ batch, userEvent, showMounts, showExternalStoreRenders }: { batch: ChangeBatch | null; userEvent: UserEvent | null; showMounts: boolean; showExternalStoreRenders: boolean }) {
  const [selectedChangeId, setSelectedChangeId] = useState<string | null>(null);
  const [inspectorWidth, setInspectorWidth] = useState(260);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    setSelectedChangeId(null);
    setCopyState('idle');
  }, [batch?.sequence]);

  useEffect(() => {
    if (batch && selectedChangeId && !getVisibleChanges(batch, showMounts, showExternalStoreRenders).some((change) => change.id === selectedChangeId)) {
      setSelectedChangeId(null);
    }
  }, [batch, selectedChangeId, showMounts, showExternalStoreRenders]);

  if (userEvent) {
    return (
      <aside className="react-lens-detail-pane">
        <div className="react-lens-detail-header">
          <span>{userEvent.label}</span>
          <span>{userEvent.time}</span>
        </div>
        <dl className="react-lens-node-facts react-lens-event-facts">
          <div>
            <dt>Event</dt>
            <dd>{userEvent.kind}</dd>
          </div>
          <div>
            <dt>Target</dt>
            <dd title={userEvent.selector}>{userEvent.selector}</dd>
          </div>
          <div>
            <dt>Timestamp</dt>
            <dd>{userEvent.timestamp}</dd>
          </div>
        </dl>
      </aside>
    );
  }

  if (!batch) {
    return <aside className="react-lens-detail-pane"><div className="react-lens-empty">Select a commit</div></aside>;
  }

  const visibleChanges = getVisibleChanges(batch, showMounts, showExternalStoreRenders);
  const propsChanged = visibleChanges.filter((change) => change.cause === 'props-changed').length;
  const hooksChanged = visibleChanges.filter((change) => change.cause === 'state-changed' || change.cause === 'external-store-changed').length;
  const initialRenders = visibleChanges.filter((change) => change.cause === 'initial-render').length;
  const parentRendered = visibleChanges.filter((change) => change.cause === 'parent-rendered').length;
  const changedPropCount = visibleChanges.reduce((sum, change) => sum + change.changedProps.length, 0);
  const selectedChange = visibleChanges.find((change) => change.id === selectedChangeId) ?? null;
  const renderTrees = getRenderTrees(visibleChanges);
  const selectedTreeNode = selectedChangeId ? findTreeNode(renderTrees, selectedChangeId) : null;
  const maxDuration = Math.max(0, ...renderTrees.map((change) => change.totalDuration));
  const treeLayouts = renderTrees.map((tree) => getTreeLayout(tree, getRootWidth(tree, maxDuration)));
  const currentBatch = batch;

  function startInspectorResize(event: ReactMouseEvent<HTMLDivElement>) {
    const startX = event.clientX;
    const startWidth = inspectorWidth;

    function onMove(moveEvent: MouseEvent) {
      setInspectorWidth(Math.max(190, Math.min(460, startWidth - (moveEvent.clientX - startX))));
    }

    function onUp() {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.classList.remove('react-lens-resizing');
    }

    document.body.classList.add('react-lens-resizing');
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    event.preventDefault();
  }

  async function copyCommitExport() {
    try {
      await navigator.clipboard.writeText(getCommitExport(currentBatch, visibleChanges, renderTrees));
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  return (
    <aside className="react-lens-detail-pane">
      <div className="react-lens-detail-header">
        <span>Commit #{batch.sequence}</span>
        <div className="react-lens-detail-header-actions">
          <span>{visibleChanges.length} components</span>
          <button className="react-lens-toolbar-button" type="button" onClick={copyCommitExport}>{copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy export'}</button>
        </div>
      </div>
      {batch.action ? <div className="react-lens-action-banner" title={batch.action.selector}>{batch.action.label}</div> : null}
      <div
        className={`react-lens-detail-body ${selectedChange ? 'react-lens-detail-body-inspecting' : ''}`}
        style={{ gridTemplateColumns: `minmax(0, 1fr) 6px ${inspectorWidth}px` }}
      >
        <div className="react-lens-detail-main">
          <section className="react-lens-triage">
            <div className="react-lens-summary-grid">
              <TriageStat label="renders" value={visibleChanges.length} />
              <TriageStat label="prop changes" value={changedPropCount} />
              <TriageStat label="hook changes" value={hooksChanged} />
              <TriageStat label="initial" value={initialRenders} />
              <TriageStat label="parent" value={parentRendered} />
            </div>
          </section>
          <div className="react-lens-section-title react-lens-section-title-padded">Render tree</div>
          <div className="react-lens-flamegraph">
            {visibleChanges.length === 0 ? <div className="react-lens-muted-block">No matching renders in this commit.</div> : null}
            <div className="react-lens-tree-forest">
              {treeLayouts.map(({ nodes, width, height, root }) => (
                <div className="react-lens-tree" key={root.id} style={{ width, height }}>
                  {nodes.map((node) => (
                    <button
                      className={`react-lens-flame-row ${selectedChangeId === node.change.id ? 'react-lens-flame-selected' : ''}`}
                      key={node.change.id}
                          style={{ left: node.x, top: node.y, width: node.width }}
                          type="button"
                          onClick={() => {
                            setSelectedChangeId(node.change.id);
                            highlightRenderEvent(node.change);
                          }}
                    >
                      <span className="react-lens-flame-bar">
                        <span className="react-lens-name" title={node.change.name}>{node.change.name}</span>
                          <span className="react-lens-flame-meta">{formatDuration(node.change.actualDuration)}/{formatDuration(node.change.totalDuration)} {formatCauseShort(node.change.cause)} seen x{node.change.renderCount}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="react-lens-pane-resizer" role="separator" aria-label="Resize selected node pane" onMouseDown={startInspectorResize} />
        <NodeInspector change={selectedChange} totalDuration={selectedTreeNode?.totalDuration} />
      </div>
    </aside>
  );
}

function NodeInspector({ change, totalDuration }: { change: RenderEvent | null; totalDuration?: number }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    setCopyState('idle');
  }, [change?.id]);

  if (!change) {
    return (
      <aside className="react-lens-node-inspector">
        <div className="react-lens-empty react-lens-node-empty">Select a node</div>
      </aside>
    );
  }

  const selectedChange = change;
  const origin = formatOrigin(change);
  const trigger = getTriggerLabel(change);

  async function copyNodeExport() {
    try {
      await navigator.clipboard.writeText(getNodeExport(selectedChange, totalDuration));
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  return (
    <aside className="react-lens-node-inspector">
      <div className="react-lens-node-header">
        <span className="react-lens-section-title">Selected node</span>
        <strong title={change.name}>{change.name}</strong>
        <button className="react-lens-toolbar-button" type="button" onClick={copyNodeExport}>{copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy node'}</button>
      </div>
      <dl className="react-lens-node-facts">
        <div>
          <dt>Trigger</dt>
          <dd>{trigger}</dd>
        </div>
        <div>
          <dt>Render</dt>
          <dd>seen x{change.renderCount}</dd>
        </div>
        {change.actualDuration ? (
          <div>
            <dt>Self duration</dt>
            <dd>{formatDuration(change.actualDuration)}</dd>
          </div>
        ) : null}
        {totalDuration && totalDuration !== change.actualDuration ? (
          <div>
            <dt>Total duration</dt>
            <dd>{formatDuration(totalDuration)}</dd>
          </div>
        ) : null}
        {origin ? (
          <div>
            <dt>Source</dt>
            <dd title={origin}>{origin}</dd>
          </div>
        ) : null}
        {change.ownerStack.length > 0 ? (
          <div>
            <dt>Owner</dt>
            <dd className="react-lens-owner-path" title={change.ownerStack.join(' > ')}>{change.ownerStack.join(' > ')}</dd>
          </div>
        ) : null}
        {change.domSelector ? (
          <div>
            <dt>DOM</dt>
            <dd title={change.domSelector}>{change.domSelector}</dd>
          </div>
        ) : null}
      </dl>
      <div className="react-lens-section-title">Prop diff</div>
      {change.propChanges?.length ? <PropDiffs change={change} /> : <div className="react-lens-muted-block">No prop value diff captured.</div>}
      <div className="react-lens-section-title">Hook diff</div>
      {change.hookChanges?.length ? <HookDiffs change={change} /> : <div className="react-lens-muted-block">No hook value diff captured.</div>}
    </aside>
  );
}

function TriageStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="react-lens-stat">
      <span>{value}</span>
      <small>{label}</small>
    </div>
  );
}

function PropDiffs({ change }: { change: RenderEvent }) {
  const propChanges = change.propChanges?.filter((propChange) => propChange.name) ?? [];

  if (propChanges.length === 0) {
    return null;
  }

  return (
    <div className="react-lens-prop-diffs">
      {propChanges.slice(0, 4).map((propChange) => (
        <div className="react-lens-prop-diff" key={propChange.name}>
          <strong>{propChange.name}</strong>
          <code>{formatPropValue(propChange.previous)}</code>
          <span>-&gt;</span>
          <code>{formatPropValue(propChange.current)}</code>
        </div>
      ))}
      {propChanges.length > 4 ? <span className="react-lens-muted">+{propChanges.length - 4} props</span> : null}
    </div>
  );
}

function HookDiffs({ change }: { change: RenderEvent }) {
  const hookChanges = change.hookChanges ?? [];

  if (hookChanges.length === 0) {
    return null;
  }

  return (
    <div className="react-lens-prop-diffs">
      {hookChanges.slice(0, 4).map((hookChange) => (
        <div className="react-lens-prop-diff" key={`${hookChange.kind}:${hookChange.index}`}>
          <strong title={`raw hook #${hookChange.index}${hookChange.identity ? ` · ${hookChange.identity}` : ''}`}>{formatHookChangeLabel(hookChange)}</strong>
          <code>{formatPropValue(hookChange.previous)}</code>
          <span>-&gt;</span>
          <code>{formatPropValue(hookChange.current)}</code>
        </div>
      ))}
      {hookChanges.length > 4 ? <span className="react-lens-muted">+{hookChanges.length - 4} hooks</span> : null}
    </div>
  );
}

function getCommitExport(batch: ChangeBatch, visibleChanges: RenderEvent[], renderTrees: RenderTreeNode[]): string {
  const propsChanged = visibleChanges.filter((change) => change.cause === 'props-changed').length;
  const stateChanged = visibleChanges.filter((change) => change.cause === 'state-changed').length;
  const externalStoreChanged = visibleChanges.filter((change) => change.cause === 'external-store-changed').length;
  const initialRenders = visibleChanges.filter((change) => change.cause === 'initial-render').length;
  const parentRendered = visibleChanges.filter((change) => change.cause === 'parent-rendered').length;

  return JSON.stringify({
    tool: 'react-lens',
    commit: {
      sequence: batch.sequence,
      time: batch.time,
      timestamp: batch.timestamp,
      action: batch.action ?? null,
      summary: {
        components: visibleChanges.length,
        propChangeComponents: propsChanged,
        stateChangeComponents: stateChanged,
        externalStoreChangeComponents: externalStoreChanged,
        initialRenderComponents: initialRenders,
        parentRenderedComponents: parentRendered,
        changedProps: visibleChanges.reduce((sum, change) => sum + change.changedProps.length, 0),
      },
    },
    components: visibleChanges.map((change) => ({
      id: change.id,
      name: change.name,
      cause: change.cause,
      sessionRenderCount: change.renderCount,
      selfDurationMs: change.actualDuration ?? null,
      totalDurationMs: findTreeNode(renderTrees, change.id)?.totalDuration ?? change.actualDuration ?? null,
      depth: change.depth,
      parentId: change.parentId,
      ownerStack: change.ownerStack,
      source: change.source ?? null,
      domSelector: change.domSelector ?? null,
      domRect: change.domRect ?? null,
      changedProps: change.changedProps,
      propChanges: change.propChanges?.map((propChange) => ({
        name: propChange.name,
        previous: formatPropValue(propChange.previous),
        current: formatPropValue(propChange.current),
      })) ?? [],
      hookChanges: change.hookChanges?.map((hookChange) => ({
        index: hookChange.index,
        kindIndex: hookChange.kindIndex,
        kind: hookChange.kind,
        hookType: hookChange.hookType ?? null,
        source: hookChange.source ?? null,
        identity: hookChange.identity ?? null,
        previous: formatPropValue(hookChange.previous),
        current: formatPropValue(hookChange.current),
      })) ?? [],
    })),
  }, null, 2);
}

function getNodeExport(change: RenderEvent, totalDuration: number | undefined): string {
  return JSON.stringify({
    tool: 'react-lens',
    component: getComponentExport(change, totalDuration),
  }, null, 2);
}

function getComponentExport(change: RenderEvent, totalDuration: number | undefined) {
  return {
    id: change.id,
    name: change.name,
    cause: change.cause,
    sessionRenderCount: change.renderCount,
    selfDurationMs: change.actualDuration ?? null,
    totalDurationMs: totalDuration ?? change.actualDuration ?? null,
    depth: change.depth,
    parentId: change.parentId,
    ownerStack: change.ownerStack,
    source: change.source ?? null,
    domSelector: change.domSelector ?? null,
    domRect: change.domRect ?? null,
    changedProps: change.changedProps,
    propChanges: change.propChanges?.map((propChange) => ({
      name: propChange.name,
      previous: formatPropValue(propChange.previous),
      current: formatPropValue(propChange.current),
    })) ?? [],
    hookChanges: change.hookChanges?.map((hookChange) => ({
      index: hookChange.index,
      kindIndex: hookChange.kindIndex,
      kind: hookChange.kind,
      hookType: hookChange.hookType ?? null,
      source: hookChange.source ?? null,
      identity: hookChange.identity ?? null,
      previous: formatPropValue(hookChange.previous),
      current: formatPropValue(hookChange.current),
    })) ?? [],
  };
}

function getVisibleChanges(batch: ChangeBatch, _showMounts: boolean, showExternalStoreRenders: boolean): RenderEvent[] {
  return batch.changes.filter((change) => change.cause === 'props-changed' || change.cause === 'state-changed' || (showExternalStoreRenders && change.cause === 'external-store-changed'));
}

function getBatchPreviewChanges(batch: ChangeBatch, showExternalStoreRenders: boolean): RenderEvent[] {
  return batch.changes.filter((change) => showExternalStoreRenders || change.cause !== 'external-store-changed');
}

function getLogItems(batches: ChangeBatch[], userEvents: UserEvent[]): LogItem[] {
  return [
    ...batches.map((batch) => ({ id: `commit:${batch.sequence}`, kind: 'commit' as const, timestamp: batch.timestamp, time: batch.time, batch })),
    ...userEvents.map((event) => ({ id: event.id, kind: 'user-event' as const, timestamp: event.timestamp, time: event.time, event })),
  ].sort((a, b) => b.timestamp - a.timestamp || getLogItemSequence(b) - getLogItemSequence(a));
}

function getLogItemSequence(item: LogItem): number {
  return item.kind === 'commit' ? item.batch.sequence : item.event.sequence;
}

function getSelectedRangeItems(items: LogItem[], startId: string | null, endId: string | null): LogItem[] {
  if (!startId || !endId) {
    return [];
  }

  const startIndex = items.findIndex((item) => item.id === startId);
  const endIndex = items.findIndex((item) => item.id === endId);

  if (startIndex === -1 || endIndex === -1) {
    return [];
  }

  const from = Math.min(startIndex, endIndex);
  const to = Math.max(startIndex, endIndex);
  return items.slice(from, to + 1);
}

function getRangeExport(items: LogItem[], showExternalStoreRenders: boolean): string {
  return JSON.stringify({
    tool: 'react-lens',
    range: {
      itemCount: items.length,
      startTimestamp: items.at(-1)?.timestamp ?? null,
      endTimestamp: items[0]?.timestamp ?? null,
    },
    items: [...items].reverse().map((item) => getLogItemExport(item, showExternalStoreRenders)),
  }, null, 2);
}

function getLogItemExport(item: LogItem, showExternalStoreRenders: boolean) {
  if (item.kind === 'user-event') {
    return {
      type: 'user-event',
      id: item.id,
      kind: item.event.kind,
      label: item.event.label,
      selector: item.event.selector,
      time: item.event.time,
      timestamp: item.event.timestamp,
    };
  }

  const changes = getBatchPreviewChanges(item.batch, showExternalStoreRenders);
  return {
    type: 'commit',
    id: item.id,
    sequence: item.batch.sequence,
    time: item.batch.time,
    timestamp: item.batch.timestamp,
    action: item.batch.action ?? null,
    components: changes.map((change) => getComponentExport(change, change.actualDuration)),
  };
}

function getRenderTrees(changes: RenderEvent[]): RenderTreeNode[] {
  const nodes = new Map<string, RenderTreeNode>();
  const roots: RenderTreeNode[] = [];

  for (const change of changes) {
    nodes.set(change.id, { ...change, children: [], totalDuration: change.actualDuration ?? 0 });
  }

  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;

    if (parent) {
      parent.children.push(node);
      continue;
    }

    roots.push(node);
  }

  for (const root of roots) {
    computeTotalDuration(root);
  }

  return roots;
}

function getRootWidth(root: RenderTreeNode, maxDuration: number): number {
  if (!root.totalDuration || maxDuration <= 0) {
    return 220;
  }

  return Math.round(80 + (root.totalDuration / maxDuration) * 520);
}

function computeTotalDuration(node: RenderTreeNode): number {
  node.totalDuration = (node.actualDuration ?? 0) + node.children.reduce((sum, child) => sum + computeTotalDuration(child), 0);
  return node.totalDuration;
}

function findTreeNode(nodes: RenderTreeNode[], id: string): RenderTreeNode | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }

    const child = findTreeNode(node.children, id);

    if (child) {
      return child;
    }
  }

  return null;
}

function getTreeLayout(root: RenderTreeNode, width: number): { nodes: TreeLayoutNode[]; width: number; height: number; root: RenderTreeNode } {
  const nodes: TreeLayoutNode[] = [];
  let maxY = 0;
  let maxX = width;

  function visit(node: RenderTreeNode, x: number, y: number, nodeWidth: number): void {
    const displayWidth = Math.max(TREE_MIN_NODE_WIDTH, nodeWidth);
    nodes.push({ change: node, x, y, width: displayWidth });
    maxY = Math.max(maxY, y);
    maxX = Math.max(maxX, x + displayWidth);

    if (node.children.length === 0) {
      return;
    }

    const childY = y + 28;
    const parentDuration = node.totalDuration;
    const childDurationTotal = node.children.reduce((sum, child) => sum + child.totalDuration, 0);
    const basis = parentDuration > 0 ? Math.max(parentDuration, childDurationTotal) : childDurationTotal;
    let childX = x;

    for (const child of node.children) {
      const share = basis > 0 ? child.totalDuration / basis : 1 / node.children.length;
      const childWidth = Math.max(TREE_MIN_NODE_WIDTH, nodeWidth * share);
      visit(child, childX, childY, childWidth);
      childX += childWidth + TREE_GAP;
    }
  }

  visit(root, 0, 0, width);

  return { nodes, width: maxX, height: maxY + 22, root };
}

function formatDuration(duration: number | undefined): string {
  if (!duration || duration < 0.1) {
    return '';
  }

  return `${duration.toFixed(duration < 10 ? 1 : 0)}ms`;
}

function formatCauseShort(cause: RenderEvent['cause']): string {
  if (cause === 'props-changed') {
    return 'props';
  }

  if (cause === 'state-changed') {
    return 'state';
  }

  if (cause === 'external-store-changed') {
    return 'store';
  }

  if (cause === 'parent-rendered') {
    return 'parent';
  }

  return 'initial';
}

function getTriggerLabel(change: RenderEvent): string {
  if (change.cause === 'props-changed') {
    return `${change.changedProps.length} prop${change.changedProps.length === 1 ? '' : 's'} changed`;
  }

  if (change.cause === 'state-changed') {
    return `${change.hookChanges?.length ?? 0} state hook${change.hookChanges?.length === 1 ? '' : 's'} changed`;
  }

  if (change.cause === 'external-store-changed') {
    return `${change.hookChanges?.length ?? 0} external store hook${change.hookChanges?.length === 1 ? '' : 's'} changed`;
  }

  return 'mounted / initial render';
}

function formatHookChangeLabel(hookChange: NonNullable<RenderEvent['hookChanges']>[number]): string {
  const kind = hookChange.kind === 'external-store' ? 'external store' : 'state';
  const type = hookChange.hookType ? ` (${hookChange.hookType})` : '';
  const source = hookChange.source && hookChange.source !== 'getSnapshot' ? ` · ${hookChange.source}` : '';
  return `${kind} #${hookChange.kindIndex}${type}${source}`;
}

function formatPropValue(value: unknown): string {
  if (typeof value === 'string') {
    return JSON.stringify(value.length > 32 ? `${value.slice(0, 32)}...` : value);
  }

  if (typeof value === 'number' || typeof value === 'boolean' || value == null) {
    return String(value);
  }

  if (Array.isArray(value)) {
    return `Array(${value.length})`;
  }

  if (typeof value === 'function') {
    return `fn ${value.name || 'anonymous'}`;
  }

  if (typeof value === 'object') {
    return value?.constructor?.name && value.constructor.name !== 'Object' ? value.constructor.name : 'Object';
  }

  return typeof value;
}

function formatOrigin(change: RenderEvent): string | null {
  if (!change.source?.fileName) {
    return null;
  }

  const line = change.source.lineNumber ? `:${change.source.lineNumber}` : '';
  const column = change.source.columnNumber ? `:${change.source.columnNumber}` : '';
  return `${change.source.fileName}${line}${column}`;
}

function formatOwnerStack(ownerStack: string[]): string {
  if (ownerStack.length <= 4) {
    return ownerStack.join(' > ');
  }

  return `${ownerStack.slice(0, 2).join(' > ')} > ... > ${ownerStack.at(-1)}`;
}

function useDraggableOverlay() {
  const dragState = useRef<{ offsetX: number; offsetY: number } | null>(null);
  const [, setDragging] = useState(false);

  useEffect(() => {
    function onMove(event: MouseEvent) {
      if (!dragState.current || !container) {
        return;
      }

      const nextLeft = event.clientX - dragState.current.offsetX;
      const nextTop = event.clientY - dragState.current.offsetY;
      container.classList.add('react-lens-moving');
      setOverlayPosition(nextLeft, nextTop);
    }

    function onUp() {
      if (dragState.current) {
        dockOverlayToNearestEdge();
      }

      dragState.current = null;
      setDragging(false);
      document.body.classList.remove('react-lens-dragging');
    }

    function onResize() {
      clampOverlayToViewport();
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (node: HTMLElement | null) => {
    if (!node) {
      return;
    }

    node.onmousedown = (event) => {
      if (!container) {
        return;
      }

      const rect = container.getBoundingClientRect();
      dragState.current = {
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
      };
      setDragging(true);
      container.classList.add('react-lens-moving');
      document.body.classList.add('react-lens-dragging');
      event.preventDefault();
    };
  };
}

function setOverlayPosition(left: number, top: number): void {
  if (!container) {
    return;
  }

  const position = clampPosition(left, top);
  container.style.left = `${position.left}px`;
  container.style.top = `${position.top}px`;
  container.style.right = 'auto';
  container.style.bottom = 'auto';
}

function clampOverlayToViewport(): void {
  if (!container) {
    return;
  }

  const rect = container.getBoundingClientRect();
  setOverlayPosition(rect.left, rect.top);
}

function dockOverlayToNearestEdge(): void {
  if (!container) {
    return;
  }

  const rect = container.getBoundingClientRect();
  const distances = [
    { edge: 'left', value: rect.left },
    { edge: 'right', value: window.innerWidth - rect.right },
    { edge: 'top', value: rect.top },
    { edge: 'bottom', value: window.innerHeight - rect.bottom },
  ].sort((a, b) => a.value - b.value);
  const position = clampPosition(rect.left, rect.top);

  if (distances[0].edge === 'left') {
    position.left = OVERLAY_MARGIN;
  }

  if (distances[0].edge === 'right') {
    position.left = Math.max(OVERLAY_MARGIN, window.innerWidth - container.offsetWidth - OVERLAY_MARGIN);
  }

  if (distances[0].edge === 'top') {
    position.top = OVERLAY_MARGIN;
  }

  if (distances[0].edge === 'bottom') {
    position.top = Math.max(OVERLAY_MARGIN, window.innerHeight - container.offsetHeight - OVERLAY_MARGIN);
  }

  container.classList.remove('react-lens-moving');
  setOverlayPosition(position.left, position.top);
}

function clampPosition(left: number, top: number): { left: number; top: number } {
  if (!container) {
    return { left, top };
  }

  const maxLeft = Math.max(OVERLAY_MARGIN, window.innerWidth - container.offsetWidth - OVERLAY_MARGIN);
  const maxTop = Math.max(OVERLAY_MARGIN, window.innerHeight - container.offsetHeight - OVERLAY_MARGIN);

  return {
    left: Math.max(OVERLAY_MARGIN, Math.min(left, maxLeft)),
    top: Math.max(OVERLAY_MARGIN, Math.min(top, maxTop)),
  };
}

const styles = `
#react-lens-root {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483647;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  transition: left 180ms ease, top 180ms ease;
}

#react-lens-root.react-lens-moving {
  transition: none;
}

.react-lens-panel {
  width: min(380px, calc(100vw - 32px));
  max-height: min(440px, calc(100vh - 32px));
  overflow: hidden;
  color: #e5f5ff;
  background: linear-gradient(180deg, rgba(3, 10, 24, 0.97), rgba(8, 13, 31, 0.94));
  border: 1px solid rgba(94, 234, 212, 0.34);
  border-radius: 14px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.46), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(16px);
}

.react-lens-panel-expanded {
  width: min(980px, calc(100vw - 32px));
  max-height: min(680px, calc(100vh - 32px));
}

.react-lens-size-s.react-lens-panel-expanded {
  width: min(780px, calc(100vw - 32px));
}

.react-lens-size-l.react-lens-panel-expanded {
  width: min(1240px, calc(100vw - 32px));
  max-height: min(820px, calc(100vh - 32px));
}

.react-lens-size-s:not(.react-lens-panel-expanded) {
  width: min(320px, calc(100vw - 32px));
}

.react-lens-size-l:not(.react-lens-panel-expanded) {
  width: min(480px, calc(100vw - 32px));
  max-height: min(560px, calc(100vh - 32px));
}

.react-lens-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-bottom: 1px solid rgba(94, 234, 212, 0.18);
  cursor: grab;
  user-select: none;
}

.react-lens-dragging,
.react-lens-dragging *,
.react-lens-resizing,
.react-lens-resizing * {
  cursor: grabbing !important;
  user-select: none !important;
}

.react-lens-resizing,
.react-lens-resizing * {
  cursor: col-resize !important;
}

.react-lens-title {
  pointer-events: none;
}

.react-lens-actions {
  display: flex;
  gap: 6px;
  align-items: center;
}

.react-lens-toggle {
  color: #dbeafe;
  background: rgba(37, 99, 235, 0.22);
  border: 1px solid rgba(147, 197, 253, 0.18);
  border-radius: 999px;
  padding: 2px 7px;
  font: inherit;
  font-size: 10px;
  font-weight: 850;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
}

.react-lens-toggle-on {
  background: #5eead4;
}

.react-lens-toggle-off {
  color: #fef2f2;
  background: #ef4444;
}

.react-lens-list {
  max-height: inherit;
  overflow: auto;
}

.react-lens-panel-expanded .react-lens-list {
  overflow: hidden;
}

.react-lens-settings {
  padding: 10px 12px;
  background: rgba(15, 23, 42, 0.82);
  border-bottom: 1px solid rgba(94, 234, 212, 0.16);
}

.react-lens-setting-row {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  color: #e2e8f0;
  font-size: 11px;
}

.react-lens-setting-row span {
  display: grid;
  gap: 3px;
}

.react-lens-setting-row small {
  color: rgba(226, 232, 240, 0.56);
  font-size: 10px;
}

.react-lens-switch {
  min-width: 42px;
  padding: 4px 8px;
  color: #fef2f2;
  background: rgba(239, 68, 68, 0.35);
  border: 1px solid rgba(248, 113, 113, 0.35);
  border-radius: 999px;
  font: inherit;
  font-size: 10px;
  font-weight: 850;
  text-transform: uppercase;
  cursor: pointer;
}

.react-lens-switch-on {
  color: #042f2e;
  background: #5eead4;
  border-color: rgba(94, 234, 212, 0.55);
}

.react-lens-empty {
  padding: 18px 12px;
  color: rgba(226, 232, 240, 0.62);
  font-size: 12px;
}

.react-lens-row {
  display: block;
  padding: 9px 10px;
  font-size: 11px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
}

.react-lens-virtual-space {
  position: relative;
}

.react-lens-commit-timeline .react-lens-row {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
}

.react-lens-profiler {
  display: grid;
  grid-template-columns: minmax(160px, 24%) minmax(420px, 1fr);
  height: min(620px, calc(100vh - 96px));
  min-height: 0;
}

.react-lens-commit-timeline {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  border-right: 1px solid rgba(94, 234, 212, 0.16);
}

.react-lens-commit-toolbar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  gap: 5px;
  align-items: center;
  padding: 6px;
  background: rgba(3, 10, 24, 0.96);
  border-bottom: 1px solid rgba(94, 234, 212, 0.16);
}

.react-lens-toolbar-button {
  padding: 2px 6px;
  color: #dbeafe;
  background: rgba(37, 99, 235, 0.18);
  border: 1px solid rgba(147, 197, 253, 0.14);
  border-radius: 999px;
  font: inherit;
  font-size: 9px;
  font-weight: 850;
  cursor: pointer;
}

.react-lens-toolbar-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.react-lens-commit-button {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
  height: 42px;
  box-sizing: border-box;
  color: inherit;
  text-align: left;
  background: transparent;
  border: 0;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
  cursor: pointer;
}

.react-lens-action-dot {
  flex: none;
  padding: 1px 5px;
  color: #fde68a;
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.18);
  border-radius: 999px;
  font-size: 9px;
}

.react-lens-action-banner {
  position: sticky;
  top: 29px;
  z-index: 1;
  padding: 4px 8px;
  overflow: hidden;
  color: #fde68a;
  background: rgba(245, 158, 11, 0.12);
  border-bottom: 1px solid rgba(245, 158, 11, 0.16);
  font-size: 10px;
  font-weight: 850;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-commit-button:hover,
.react-lens-commit-selected {
  background: rgba(94, 234, 212, 0.08);
}

.react-lens-range-selected {
  box-shadow: inset 3px 0 0 rgba(94, 234, 212, 0.72);
}

.react-lens-detail-pane {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  font-size: 10px;
  line-height: 1.25;
  background: rgba(2, 6, 23, 0.38);
}

.react-lens-detail-header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  padding: 6px 9px;
  color: #e2e8f0;
  font-size: 10px;
  font-weight: 900;
  background: rgba(3, 10, 24, 0.96);
  border-bottom: 1px solid rgba(94, 234, 212, 0.16);
}

.react-lens-detail-header-actions {
  display: flex;
  gap: 7px;
  align-items: center;
}

.react-lens-detail-body {
  display: grid;
  min-height: 0;
}

.react-lens-detail-main {
  min-width: 0;
}

.react-lens-pane-resizer {
  width: 6px;
  cursor: col-resize;
  background: linear-gradient(90deg, transparent, rgba(94, 234, 212, 0.18), transparent);
}

.react-lens-pane-resizer:hover {
  background: rgba(94, 234, 212, 0.24);
}

.react-lens-node-inspector {
  position: sticky;
  top: 29px;
  display: grid;
  align-content: start;
  gap: 7px;
  min-width: 0;
  max-height: calc(min(620px, calc(100vh - 96px)) - 29px);
  overflow: auto;
  padding: 7px;
  background: rgba(3, 10, 24, 0.62);
  border-left: 1px solid rgba(94, 234, 212, 0.14);
}

.react-lens-node-header {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.react-lens-node-header strong {
  min-width: 0;
  overflow: hidden;
  color: #f8fafc;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-node-facts {
  display: grid;
  gap: 4px;
  margin: 0;
}

.react-lens-node-facts div {
  display: grid;
  gap: 1px;
  min-width: 0;
  padding: 4px 5px;
  background: rgba(2, 6, 23, 0.42);
  border: 1px solid rgba(148, 163, 184, 0.09);
  border-radius: 5px;
}

.react-lens-node-facts dt {
  color: rgba(226, 232, 240, 0.46);
  font-size: 8px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.react-lens-node-facts dd {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: rgba(226, 232, 240, 0.9);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-node-facts .react-lens-owner-path {
  overflow: visible;
  text-overflow: clip;
  white-space: normal;
  word-break: break-word;
}

.react-lens-node-empty {
  padding: 6px;
  font-size: 10px;
}

.react-lens-triage {
  display: grid;
  gap: 4px;
  padding: 6px;
  background:
    radial-gradient(circle at top left, rgba(94, 234, 212, 0.14), transparent 34%),
    rgba(15, 23, 42, 0.26);
  border-bottom: 1px solid rgba(94, 234, 212, 0.14);
}

.react-lens-summary-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.react-lens-stat {
  display: flex;
  gap: 4px;
  align-items: baseline;
  padding: 1px 6px;
  background: rgba(2, 6, 23, 0.58);
  border: 1px solid rgba(148, 163, 184, 0.12);
  border-radius: 999px;
}

.react-lens-stat span {
  color: #f8fafc;
  font-size: 10px;
  font-weight: 950;
}

.react-lens-stat small,
.react-lens-section-title {
  color: rgba(226, 232, 240, 0.58);
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.react-lens-section-title-padded {
  padding: 6px 8px 0;
}

.react-lens-flame-meta {
  min-width: 0;
  overflow: hidden;
  color: rgba(226, 232, 240, 0.54);
  font-size: 9px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-flame-meta {
  flex: none;
  margin-left: auto;
}

.react-lens-details-visible {
  display: flex;
}

.react-lens-muted-block {
  padding: 5px;
  color: rgba(226, 232, 240, 0.62);
  background: rgba(148, 163, 184, 0.08);
  border: 1px dashed rgba(148, 163, 184, 0.18);
  border-radius: 7px;
}

.react-lens-flamegraph {
  padding: 6px;
  overflow-x: auto;
}

.react-lens-tree-forest {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  min-width: max-content;
}

.react-lens-tree {
  position: relative;
  flex: none;
  padding: 4px;
  background: rgba(2, 6, 23, 0.16);
  border: 1px solid rgba(148, 163, 184, 0.06);
  border-radius: 7px;
}

.react-lens-flame-row {
  position: absolute;
  display: block;
  overflow: hidden;
  padding: 0;
  color: inherit;
  text-align: left;
  background: transparent;
  border: 0;
  font: inherit;
  cursor: pointer;
}

.react-lens-flame-row:hover .react-lens-flame-bar,
.react-lens-flame-selected .react-lens-flame-bar {
  border-color: rgba(94, 234, 212, 0.46);
  background: linear-gradient(90deg, rgba(94, 234, 212, 0.28), rgba(37, 99, 235, 0.22));
}

.react-lens-flame-bar {
  display: flex;
  gap: 5px;
  align-items: center;
  width: 100%;
  min-width: 0;
  overflow: hidden;
  min-height: 20px;
  padding: 2px 5px;
  background: linear-gradient(90deg, rgba(94, 234, 212, 0.12), rgba(37, 99, 235, 0.08));
  border: 1px solid rgba(94, 234, 212, 0.12);
  border-radius: 4px;
}

.react-lens-row:hover {
  background: rgba(94, 234, 212, 0.06);
}

.react-lens-row-main {
  display: flex;
  gap: 7px;
  align-items: center;
}

.react-lens-batch-main {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.react-lens-batch-title {
  min-width: 0;
  overflow: hidden;
  color: #e2e8f0;
  font-weight: 850;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-components {
  display: grid;
  gap: 7px;
}

.react-lens-component {
  min-width: 0;
  padding: 7px 8px;
  background: rgba(15, 23, 42, 0.42);
  border: 1px solid rgba(148, 163, 184, 0.09);
  border-radius: 10px;
}

.react-lens-component:hover {
  background: rgba(94, 234, 212, 0.06);
}

.react-lens-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: #f8fafc;
  font-size: 10px;
  font-weight: 750;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-cause,
.react-lens-count,
.react-lens-props {
  flex: none;
  padding: 1px 4px;
  font-size: 9px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 999px;
}

.react-lens-time {
  flex: none;
  margin-left: auto;
  color: rgba(226, 232, 240, 0.48);
  font-size: 10px;
}

.react-lens-details {
  display: none;
  flex-wrap: wrap;
  gap: 3px;
  margin-top: 2px;
  min-width: 0;
}

.react-lens-panel-expanded .react-lens-details {
  display: flex;
}

.react-lens-prop-diffs {
  display: grid;
  gap: 2px;
}

.react-lens-prop-diff {
  display: grid;
  grid-template-columns: minmax(62px, 0.65fr) minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 4px;
  align-items: center;
  padding: 2px 5px;
  color: rgba(226, 232, 240, 0.86);
  background: rgba(2, 6, 23, 0.46);
  border: 1px solid rgba(148, 163, 184, 0.1);
  border-radius: 5px;
}

.react-lens-prop-diff strong {
  min-width: 0;
  overflow: hidden;
  color: #fecdd3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-prop-diff code {
  min-width: 0;
  overflow: hidden;
  color: #bae6fd;
  font: inherit;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-prop,
.react-lens-muted,
.react-lens-origin,
.react-lens-owner,
.react-lens-dom {
  max-width: 100%;
  overflow: hidden;
  padding: 1px 4px;
  font-size: 9px;
  color: #fecdd3;
  background: rgba(225, 29, 72, 0.16);
  border: 1px solid rgba(251, 113, 133, 0.16);
  border-radius: 999px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.react-lens-muted {
  color: rgba(226, 232, 240, 0.62);
  background: rgba(148, 163, 184, 0.1);
}

.react-lens-origin {
  color: #bfdbfe;
  background: rgba(37, 99, 235, 0.18);
}

.react-lens-owner {
  color: #ddd6fe;
  background: rgba(124, 58, 237, 0.16);
}

.react-lens-dom {
  color: #bbf7d0;
  background: rgba(22, 163, 74, 0.16);
}

.react-lens-more {
  padding: 8px 12px 10px;
  color: rgba(94, 234, 212, 0.7);
  font-size: 11px;
  text-align: center;
}

.react-lens-more-inline {
  padding: 2px 8px 0;
  color: rgba(94, 234, 212, 0.68);
  background: transparent;
  border: 0;
  font-size: 10px;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.react-lens-cause-initial-render {
  color: #bfdbfe;
  background: rgba(37, 99, 235, 0.22);
}

.react-lens-cause-props-changed {
  color: #fde68a;
  background: rgba(245, 158, 11, 0.2);
}

.react-lens-cause-parent-rendered {
  color: #ddd6fe;
  background: rgba(124, 58, 237, 0.18);
}

.react-lens-count {
  color: #a7f3d0;
  background: rgba(5, 150, 105, 0.16);
}

.react-lens-props {
  overflow: hidden;
  color: #fecdd3;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: rgba(225, 29, 72, 0.16);
}
`;
