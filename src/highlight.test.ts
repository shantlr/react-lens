import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHighlightsForTests, highlightRenderEvent, highlightRenderEvents } from './highlight';
import type { RenderEvent } from './types';

describe('highlightRenderEvents', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    cleanupHighlightsForTests();
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      clearRect: vi.fn(),
      resetTransform: vi.fn(),
      scale: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      strokeRect: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 30 })),
      set globalAlpha(_value: number) {},
      set strokeStyle(_value: string) {},
      set lineWidth(_value: number) {},
      set shadowColor(_value: string) {},
      set shadowBlur(_value: number) {},
      set font(_value: string) {},
      set fillStyle(_value: string) {},
    } as unknown as CanvasRenderingContext2D);
  });

  it('draws highlights on a canvas for DOM-backed render events', () => {
    const element = document.createElement('section');
    document.body.appendChild(element);
    element.getBoundingClientRect = () => ({
      x: 10,
      y: 20,
      left: 10,
      top: 20,
      right: 110,
      bottom: 70,
      width: 100,
      height: 50,
      toJSON: () => {},
    });
    const event: RenderEvent = {
      id: 'Panel:0',
      name: 'Panel',
      props: {},
      depth: 0,
      parentId: null,
      ownerStack: [],
      domRect: { x: 10, y: 20, left: 10, top: 20, right: 110, bottom: 70, width: 100, height: 50 },
      changedProps: ['items'],
      cause: 'props-changed',
      renderCount: 2,
    };

    highlightRenderEvents([event]);

    expect(document.getElementById('react-lens-highlight-canvas')).not.toBeNull();

    vi.advanceTimersByTime(900);

    expect(document.querySelector('.react-lens-highlight-box')).toBeNull();
    vi.useRealTimers();
  });

  it('draws selected-node highlight from stored DOM rect', () => {
    const event: RenderEvent = {
      id: 'Panel:0',
      name: 'Panel',
      props: {},
      depth: 0,
      parentId: null,
      ownerStack: [],
      domRect: { x: 10, y: 20, left: 10, top: 20, right: 110, bottom: 70, width: 100, height: 50 },
      changedProps: ['items'],
      cause: 'props-changed',
      renderCount: 2,
    };

    highlightRenderEvent(event);

    expect(document.getElementById('react-lens-highlight-canvas')).not.toBeNull();
    vi.useRealTimers();
  });
});
