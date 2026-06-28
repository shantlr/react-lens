import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hideOverlay, showOverlay, updateOverlay } from './overlay';
import type { RenderEvent } from './types';

function clickToggle(label: string): void {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>('.react-lens-toggle'))
    .find((toggle) => toggle.textContent?.includes(label));

  button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

describe('overlay', () => {
  beforeEach(() => {
    hideOverlay();
    document.body.innerHTML = '';
  });

  it('renders component events and removes root on hide', async () => {
    const event: RenderEvent = {
      id: 'App:0',
      name: 'App',
      props: { count: 1 },
      depth: 0,
      parentId: null,
      ownerStack: [],
      changedProps: ['count'],
      cause: 'props-changed',
      renderCount: 2,
    };

    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([event]);

    await waitFor(() => {
      expect(document.body.textContent).toContain('App');
      expect(document.body.textContent).toContain('props-changed');
      expect(document.body.textContent).toContain('count');
    });

    hideOverlay();

    expect(document.getElementById('react-lens-root')).toBeNull();
  });

  it('toggles tracking from the overlay', async () => {
    const onTrackingChange = vi.fn();

    showOverlay({ trackingEnabled: true, highlightEnabled: true, onTrackingChange });

    await waitFor(() => expect(document.body.textContent).toContain('tracking'));
    document.querySelector('.react-lens-toggle-on')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onTrackingChange).toHaveBeenCalledWith(false);
  });

  it('keeps commit-batched history and expands to show older entries', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    for (let index = 0; index < 8; index += 1) {
      updateOverlay([
        {
          id: `Item:${index}`,
          name: `Item${index}`,
          props: { value: index },
          depth: 0,
          parentId: null,
          ownerStack: [],
          changedProps: [`value${index}`],
          cause: 'props-changed',
          renderCount: index + 1,
        },
      ]);
    }

    await waitFor(() => expect(document.body.textContent).toContain('Item7'));
    expect(document.body.textContent).toContain('+2 older commits');
    expect(document.body.textContent).not.toContain('Item0');

    clickToggle('expand');

    await waitFor(() => expect(document.body.textContent).toContain('Commit #1'));
    document.querySelectorAll('.react-lens-commit-button')[7]!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(document.body.textContent).toContain('Item0'));
    document.querySelector('.react-lens-flame-row')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.body.textContent).toContain('1 prop changed'));
  });

  it('virtualizes expanded commit history', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    for (let index = 0; index < 80; index += 1) {
      updateOverlay([
        {
          id: `Virtual:${index}`,
          name: `Virtual${index}`,
          props: { value: index },
          depth: 0,
          parentId: null,
          ownerStack: [],
          changedProps: [`value${index}`],
          cause: 'props-changed',
          renderCount: index + 1,
        },
      ]);
    }

    await waitFor(() => expect(document.body.textContent).toContain('Virtual79'));
    clickToggle('expand');

    await waitFor(() => expect(document.querySelectorAll('.react-lens-row').length).toBeLessThan(80));
  });

  it('uses compact fixed spacing for expanded commit rows', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    for (let index = 0; index < 3; index += 1) {
      updateOverlay([
        { id: `Spacing:${index}`, name: `Spacing${index}`, props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'initial-render', renderCount: 1 },
      ]);
    }

    await waitFor(() => expect(document.body.textContent).toContain('Spacing2'));
    clickToggle('expand');

    await waitFor(() => expect(document.querySelectorAll<HTMLElement>('.react-lens-commit-button').length).toBe(3));
    expect(document.querySelectorAll<HTMLElement>('.react-lens-commit-button')[1]!.style.transform).toBe('translateY(42px)');
  });

  it('clears commit history from the commit list header', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      { id: 'ClearMe:0', name: 'ClearMe', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'initial-render', renderCount: 1 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('ClearMe'));
    clickToggle('expand');
    await waitFor(() => expect(document.body.textContent).toContain('Clear'));
    Array.from(document.querySelectorAll<HTMLButtonElement>('.react-lens-toolbar-button'))
      .find((button) => button.textContent === 'Clear')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(document.body.textContent).toContain('Waiting for React commit'));
    expect(document.body.textContent).not.toContain('ClearMe');
  });

  it('shows only prop-changed renders in expanded commit details', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      { id: 'Mount:0', name: 'Mount', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'initial-render', renderCount: 1 },
      { id: 'Rerender:0', name: 'Rerender', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: ['value'], cause: 'props-changed', renderCount: 2 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('Rerender'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelector('.react-lens-commit-button')).not.toBeNull());
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(document.querySelector('.react-lens-detail-pane')?.textContent).not.toContain('Mount'));
    expect(document.querySelector('.react-lens-detail-pane')?.textContent).toContain('Rerender');
  });

  it('attaches recent user click action to the next commit', async () => {
    const button = document.createElement('button');
    button.textContent = 'Run task';
    document.body.appendChild(button);
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    updateOverlay([
      { id: 'AfterClick:0', name: 'AfterClick', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: ['value'], cause: 'props-changed', renderCount: 2 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('AfterClick'));
    clickToggle('expand');
    await waitFor(() => expect(document.body.textContent).toContain('action'));
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(document.querySelector('.react-lens-detail-pane')?.textContent).toContain('click Run task'));
  });

  it('shows click, focus, and blur as timeline items', async () => {
    const button = document.createElement('button');
    button.textContent = 'Open menu';
    document.body.appendChild(button);
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));

    await waitFor(() => expect(document.body.textContent).toContain('click Open menu'));
    expect(document.body.textContent).toContain('window blur');
    expect(document.body.textContent).toContain('window focus');

    clickToggle('expand');
    await waitFor(() => expect(document.querySelectorAll('.react-lens-commit-button').length).toBeGreaterThanOrEqual(3));
    Array.from(document.querySelectorAll<HTMLButtonElement>('.react-lens-commit-button'))
      .find((row) => row.textContent?.includes('click Open menu'))!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(document.querySelector('.react-lens-detail-pane')?.textContent).toContain('Event'));
    expect(document.querySelector('.react-lens-detail-pane')?.textContent).toContain('button');
  });

  it('exports a selected timeline range', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const button = document.createElement('button');
    button.textContent = 'Save';
    document.body.appendChild(button);
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    updateOverlay([
      { id: 'AfterSave:0', name: 'AfterSave', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: ['value'], cause: 'props-changed', renderCount: 2 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('AfterSave'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelectorAll('.react-lens-commit-button').length).toBeGreaterThanOrEqual(2));
    const rows = Array.from(document.querySelectorAll<HTMLButtonElement>('.react-lens-commit-button'));
    rows[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    rows[rows.length - 1]!.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    await waitFor(() => expect(document.body.textContent).toContain(`Copy range ${rows.length}`));
    Array.from(document.querySelectorAll<HTMLButtonElement>('.react-lens-toolbar-button'))
      .find((row) => row.textContent?.startsWith('Copy range'))!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const exported = JSON.parse(writeText.mock.calls[0]![0]);
    expect(exported.tool).toBe('react-lens');
    expect(exported.items.map((item: { type: string }) => item.type)).toContain('user-event');
    expect(exported.items.map((item: { type: string }) => item.type)).toContain('commit');
    expect(JSON.stringify(exported)).toContain('AfterSave');
  });

  it('cycles overlay size presets', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    await waitFor(() => expect(document.querySelector('.react-lens-panel')).not.toBeNull());
    expect(document.querySelector('.react-lens-panel')?.className).toContain('react-lens-size-m');
    clickToggle('size');

    await waitFor(() => expect(document.querySelector('.react-lens-panel')?.className).toContain('react-lens-size-l'));
  });

  it('does not show hot components section', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    for (let index = 0; index < 3; index += 1) {
      updateOverlay([
        {
          id: 'Hot:0',
          name: 'HotComponent',
          props: { value: index },
          depth: 0,
          parentId: null,
          ownerStack: [],
          domSelector: 'button.hot',
          changedProps: ['value'],
          cause: 'props-changed',
          renderCount: index + 1,
        },
      ]);
    }

    await waitFor(() => expect(document.body.textContent).toContain('Commit #3'));
    expect(document.body.textContent).not.toContain('Hot in last 2s');
    expect(document.body.textContent).not.toContain('3x');
  });

  it('truncates long owner stacks but keeps full stack in title', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      {
        id: 'Leaf:0',
        name: 'Leaf',
        props: { value: 1 },
        depth: 3,
        parentId: 'Parent:0',
        ownerStack: ['Shell', 'Router', 'Route', 'Panel', 'Leaf'],
        changedProps: ['value'],
        cause: 'props-changed',
        renderCount: 2,
      },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('Leaf'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelector('.react-lens-commit-button')).not.toBeNull());
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.querySelector('.react-lens-flame-row')).not.toBeNull());
    document.querySelector('.react-lens-flame-row')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(document.body.textContent).toContain('Shell > Router > Route > Panel > Leaf'));
    expect(document.querySelector('[title="Shell > Router > Route > Panel > Leaf"]')).not.toBeNull();
  });

  it('keeps selected commit when newer commits arrive', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      { id: 'First:0', name: 'First', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'initial-render', renderCount: 1 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('First'));
    clickToggle('expand');
    await waitFor(() => expect(document.body.textContent).toContain('Select a commit'));
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.body.textContent).toContain('Commit #1'));

    updateOverlay([
      { id: 'Second:0', name: 'Second', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'initial-render', renderCount: 1 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('Commit #2'));
    expect(document.querySelector('.react-lens-detail-pane')?.textContent).toContain('Commit #1');
    expect(document.querySelector('.react-lens-detail-pane')?.textContent).not.toContain('Commit #2');
  });

  it('opens node inspector from a flamegraph row', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      {
        id: 'Tooltip:0',
        name: 'Tooltip',
        props: { content: 'next' },
        depth: 1,
        parentId: 'App:0',
        ownerStack: ['App'],
        domSelector: 'span.tooltip',
        changedProps: ['content'],
        propChanges: [{ name: 'content', previous: 'prev', current: 'next' }],
        cause: 'props-changed',
        renderCount: 3,
      },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('Tooltip'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelector('.react-lens-commit-button')).not.toBeNull());
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.querySelector('.react-lens-flame-row')).not.toBeNull());
    document.querySelector('.react-lens-flame-row')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(document.querySelector('.react-lens-node-inspector')?.textContent).toContain('Selected node'));
    expect(document.querySelector('.react-lens-node-inspector')?.textContent).toContain('1 prop changed');
    expect(document.querySelector('.react-lens-node-inspector')?.textContent).toContain('content');
    expect(document.querySelector('.react-lens-node-inspector')?.textContent).toContain('span.tooltip');
  });

  it('copies selected commit export for LLM analysis', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      {
        id: 'Exported:0',
        name: 'Exported',
        props: {},
        actualDuration: 2,
        depth: 0,
        parentId: null,
        ownerStack: ['App'],
        changedProps: ['value'],
        propChanges: [{ name: 'value', previous: 1, current: 2 }],
        cause: 'props-changed',
        renderCount: 4,
      },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('Exported'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelector('.react-lens-commit-button')).not.toBeNull());
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.body.textContent).toContain('Copy export'));
    Array.from(document.querySelectorAll<HTMLButtonElement>('.react-lens-toolbar-button'))
      .find((button) => button.textContent === 'Copy export')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const exported = JSON.parse(writeText.mock.calls[0]![0]);
    expect(exported.tool).toBe('react-lens');
    expect(exported.components[0].name).toBe('Exported');
    expect(exported.components[0].propChanges[0]).toEqual({ name: 'value', previous: '1', current: '2' });
  });

  it('copies selected node export for LLM analysis', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      {
        id: 'NodeExport:0',
        name: 'NodeExport',
        props: {},
        actualDuration: 1.5,
        depth: 0,
        parentId: null,
        ownerStack: ['App'],
        changedProps: ['value'],
        propChanges: [{ name: 'value', previous: 1, current: 2 }],
        hookChanges: [{ index: 0, kindIndex: 1, kind: 'state', hookType: 'State', previous: 1, current: 2 }],
        cause: 'state-changed',
        renderCount: 5,
      },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('NodeExport'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelector('.react-lens-commit-button')).not.toBeNull());
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.querySelector('.react-lens-flame-row')).not.toBeNull());
    document.querySelector('.react-lens-flame-row')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.body.textContent).toContain('Copy node'));
    Array.from(document.querySelectorAll<HTMLButtonElement>('.react-lens-toolbar-button'))
      .find((button) => button.textContent === 'Copy node')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const exported = JSON.parse(writeText.mock.calls[0]![0]);
    expect(exported.tool).toBe('react-lens');
    expect(exported.components).toBeUndefined();
    expect(exported.component.name).toBe('NodeExport');
    expect(exported.component.hookChanges[0]).toMatchObject({ kind: 'state', hookType: 'State', previous: '1', current: '2' });
  });

  it('resizes the selected node pane with the divider', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      { id: 'Resizable:0', name: 'Resizable', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: ['value'], cause: 'props-changed', renderCount: 2 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('Resizable'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelector('.react-lens-commit-button')).not.toBeNull());
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.querySelector('.react-lens-flame-row')).not.toBeNull());
    document.querySelector('.react-lens-flame-row')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.querySelector('.react-lens-pane-resizer')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 500 }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 440 }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

    await waitFor(() => expect(document.querySelector<HTMLElement>('.react-lens-detail-body')?.style.gridTemplateColumns).toContain('320px'));
  });

  it('sizes flamegraph nodes by duration relative to parent', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      { id: 'RunButton:0', name: 'RunButton', props: {}, actualDuration: 1, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'props-changed', renderCount: 12 },
      { id: 'Dropdown:1', name: 'Dropdown', props: {}, actualDuration: 0.3, depth: 1, parentId: 'RunButton:0', ownerStack: [], changedProps: [], cause: 'props-changed', renderCount: 12 },
      { id: 'Play:2', name: 'Play', props: {}, actualDuration: 0.1, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'initial-render', renderCount: 1 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('RunButton'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelector('.react-lens-commit-button')).not.toBeNull());
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.querySelectorAll<HTMLElement>('.react-lens-flame-row').length).toBe(2));

    const [runButton, dropdown] = Array.from(document.querySelectorAll<HTMLElement>('.react-lens-flame-row'));
    expect(Number.parseFloat(dropdown.style.width)).toBeLessThan(Number.parseFloat(runButton.style.width));
    expect(Number.parseFloat(dropdown.style.left)).toBe(0);

    runButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.querySelector('.react-lens-node-inspector')?.textContent).toContain('Self duration'));
    expect(document.querySelector('.react-lens-node-inspector')?.textContent).toContain('1.0ms');
    expect(document.querySelector('.react-lens-node-inspector')?.textContent).toContain('1.3ms');
  });

  it('shows changed node without parent or sibling noise', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });
    updateOverlay([
      { id: 'App:0', name: 'App', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'parent-rendered', renderCount: 2 },
      { id: 'Changed:1', name: 'Changed', props: { value: 2 }, depth: 1, parentId: 'App:0', ownerStack: [], changedProps: ['value'], cause: 'props-changed', renderCount: 2 },
      { id: 'Unchanged:2', name: 'Unchanged', props: {}, depth: 1, parentId: 'App:0', ownerStack: [], changedProps: [], cause: 'parent-rendered', renderCount: 2 },
    ]);

    await waitFor(() => expect(document.body.textContent).toContain('Changed'));
    clickToggle('expand');
    await waitFor(() => expect(document.querySelector('.react-lens-commit-button')).not.toBeNull());
    document.querySelector('.react-lens-commit-button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor(() => expect(document.querySelectorAll<HTMLElement>('.react-lens-flame-row').length).toBe(1));

    const treeText = Array.from(document.querySelectorAll<HTMLElement>('.react-lens-flame-row')).map((row) => row.textContent).join(' ');
    expect(treeText).toContain('Changed');
    expect(treeText).not.toContain('App');
    expect(treeText).not.toContain('Unchanged');
  });

  it('can be dragged by the header', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    await waitFor(() => expect(document.querySelector('.react-lens-header')).not.toBeNull());

    const root = document.getElementById('react-lens-root')!;
    Object.defineProperty(root, 'offsetWidth', { configurable: true, value: 380 });
    Object.defineProperty(root, 'offsetHeight', { configurable: true, value: 440 });
    root.getBoundingClientRect = () => ({
      x: Number.parseFloat(root.style.left || '20'),
      y: Number.parseFloat(root.style.top || '30'),
      left: Number.parseFloat(root.style.left || '20'),
      top: Number.parseFloat(root.style.top || '30'),
      right: Number.parseFloat(root.style.left || '20') + 380,
      bottom: Number.parseFloat(root.style.top || '30') + 440,
      width: 380,
      height: 440,
      toJSON: () => {},
    });

    document
      .querySelector('.react-lens-header')!
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 40, clientY: 60 }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 140, clientY: 160 }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

    expect(root.style.left).toBe('16px');
    expect(Number.parseFloat(root.style.top)).toBeGreaterThanOrEqual(16);
    expect(Number.parseFloat(root.style.top)).toBeLessThanOrEqual(Math.max(16, window.innerHeight - root.offsetHeight - 16));
  });

  it('can be dragged from header action area', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    await waitFor(() => expect(document.querySelector('.react-lens-toggle')).not.toBeNull());

    const root = document.getElementById('react-lens-root')!;
    Object.defineProperty(root, 'offsetWidth', { configurable: true, value: 380 });
    Object.defineProperty(root, 'offsetHeight', { configurable: true, value: 120 });
    root.getBoundingClientRect = () => ({
      x: Number.parseFloat(root.style.left || '20'),
      y: Number.parseFloat(root.style.top || '30'),
      left: Number.parseFloat(root.style.left || '20'),
      top: Number.parseFloat(root.style.top || '30'),
      right: Number.parseFloat(root.style.left || '20') + 380,
      bottom: Number.parseFloat(root.style.top || '30') + 120,
      width: 380,
      height: 120,
      toJSON: () => {},
    });

    document.querySelector('.react-lens-toggle')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 360, clientY: 40 }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 260, clientY: 100 }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

    expect(root.style.left).not.toBe('');
    expect(root.style.top).not.toBe('');
  });

  it('clamps overlay into the viewport when expanded', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    const root = document.getElementById('react-lens-root')!;
    Object.defineProperty(root, 'offsetWidth', { configurable: true, value: 620 });
    Object.defineProperty(root, 'offsetHeight', { configurable: true, value: 680 });
    root.style.left = '900px';
    root.style.top = '700px';
    root.getBoundingClientRect = () => ({
      x: Number.parseFloat(root.style.left),
      y: Number.parseFloat(root.style.top),
      left: Number.parseFloat(root.style.left),
      top: Number.parseFloat(root.style.top),
      right: Number.parseFloat(root.style.left) + 620,
      bottom: Number.parseFloat(root.style.top) + 680,
      width: 620,
      height: 680,
      toJSON: () => {},
    });

    await waitFor(() => expect(document.querySelectorAll('.react-lens-toggle').length).toBeGreaterThan(1));
    clickToggle('expand');

    await waitFor(() => expect(root.style.left).toBe(`${Math.max(16, window.innerWidth - 620 - 16)}px`));
    expect(root.style.top).toBe(`${Math.max(16, window.innerHeight - 680 - 16)}px`);
  });

  it('clamps overlay after first commit changes content height', async () => {
    showOverlay({ trackingEnabled: true, highlightEnabled: true });

    const root = document.getElementById('react-lens-root')!;
    let height = 90;
    Object.defineProperty(root, 'offsetWidth', { configurable: true, value: 380 });
    Object.defineProperty(root, 'offsetHeight', { configurable: true, get: () => height });
    root.style.left = '20px';
    root.style.top = `${window.innerHeight - 60}px`;
    root.getBoundingClientRect = () => ({
      x: Number.parseFloat(root.style.left),
      y: Number.parseFloat(root.style.top),
      left: Number.parseFloat(root.style.left),
      top: Number.parseFloat(root.style.top),
      right: Number.parseFloat(root.style.left) + 380,
      bottom: Number.parseFloat(root.style.top) + height,
      width: 380,
      height,
      toJSON: () => {},
    });

    height = 300;
    updateOverlay([
      { id: 'App:0', name: 'App', props: {}, depth: 0, parentId: null, ownerStack: [], changedProps: [], cause: 'initial-render', renderCount: 1 },
    ]);

    await waitFor(() => expect(root.style.top).toBe(`${Math.max(16, window.innerHeight - 300 - 16)}px`));
  });

  it('opens settings and toggles render highlighting', async () => {
    const onHighlightChange = vi.fn();

    showOverlay({ trackingEnabled: true, highlightEnabled: true, onHighlightChange });

    await waitFor(() => expect(document.body.textContent).toContain('settings'));
    document.querySelector('.react-lens-toggle')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await waitFor(() => expect(document.body.textContent).toContain('Highlight DOM renders'));
    document.querySelector('.react-lens-switch')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onHighlightChange).toHaveBeenCalledWith(false);
  });
});
