import type { RenderEvent, StoredDomRect } from './types';

const HIGHLIGHT_DURATION_MS = 900;
const MAX_HIGHLIGHTS_PER_COMMIT = 50;
const COLOR = '#5eead4';

type Highlight = {
  label: string;
  rect: DOMRect | StoredDomRect;
  startedAt: number;
};

let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let frame: number | null = null;
let highlights: Highlight[] = [];

export function highlightRenderEvents(events: RenderEvent[]): void {
  if (typeof document === 'undefined') {
    return;
  }

  const nextHighlights: Highlight[] = [];

  for (const event of events.slice(0, MAX_HIGHLIGHTS_PER_COMMIT)) {
    const rect = event.domRect;

    if (!rect) {
      continue;
    }

    if (rect.width === 0 || rect.height === 0) {
      continue;
    }

    nextHighlights.push({ label: event.name, rect, startedAt: performance.now() });
  }

  if (nextHighlights.length === 0) {
    return;
  }

  ensureCanvas();
  highlights = [...highlights, ...nextHighlights].slice(-MAX_HIGHLIGHTS_PER_COMMIT);
  scheduleDraw();
}

export function highlightRenderEvent(event: RenderEvent): void {
  if (typeof document === 'undefined') {
    return;
  }

  const rect = event.domRect;

  if (!rect || rect.width === 0 || rect.height === 0) {
    return;
  }

  ensureCanvas();
  highlights = [...highlights, { label: event.name, rect, startedAt: performance.now() }].slice(-MAX_HIGHLIGHTS_PER_COMMIT);
  scheduleDraw();
}

export function cleanupHighlightsForTests(): void {
  if (frame !== null) {
    cancelAnimationFrame(frame);
    frame = null;
  }

  highlights = [];
  canvas?.remove();
  canvas = null;
  context = null;
}

function ensureCanvas(): void {
  if (canvas && context) {
    return;
  }

  canvas = document.createElement('canvas');
  canvas.id = 'react-lens-highlight-canvas';
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '2147483646';
  canvas.setAttribute('aria-hidden', 'true');
  document.documentElement.appendChild(canvas);
  context = canvas.getContext('2d', { alpha: true });
  resizeCanvas();

  window.addEventListener('resize', resizeCanvas);
}

function resizeCanvas(): void {
  if (!canvas || !context) {
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  context.resetTransform();
  context.scale(dpr, dpr);
}

function scheduleDraw(): void {
  if (frame !== null) {
    return;
  }

  frame = requestAnimationFrame(draw);
}

function draw(now: number): void {
  frame = null;

  if (!canvas || !context) {
    return;
  }

  context.clearRect(0, 0, window.innerWidth, window.innerHeight);
  highlights = highlights.filter((highlight) => now - highlight.startedAt < HIGHLIGHT_DURATION_MS);

  for (const highlight of highlights) {
    const progress = (now - highlight.startedAt) / HIGHLIGHT_DURATION_MS;
    const alpha = Math.max(0, 1 - progress);
    drawHighlight(context, highlight, alpha);
  }

  if (highlights.length > 0) {
    scheduleDraw();
    return;
  }

  context.clearRect(0, 0, window.innerWidth, window.innerHeight);
}

function drawHighlight(ctx: CanvasRenderingContext2D, highlight: Highlight, alpha: number): void {
  const { rect, label } = highlight;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = COLOR;
  ctx.lineWidth = 2;
  ctx.shadowColor = COLOR;
  ctx.shadowBlur = 6;
  ctx.strokeRect(rect.left, rect.top, rect.width, rect.height);

  ctx.shadowBlur = 0;
  ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const labelWidth = Math.min(ctx.measureText(label).width + 10, Math.max(40, rect.width));
  const labelTop = Math.max(0, rect.top - 18);
  ctx.fillStyle = COLOR;
  ctx.fillRect(rect.left, labelTop, labelWidth, 16);
  ctx.fillStyle = '#042f2e';
  ctx.fillText(label, rect.left + 5, labelTop + 11, labelWidth - 10);
  ctx.restore();
}
