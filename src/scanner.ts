import { diffSnapshots } from './diff';
import { subscribeToCommits } from './devtools-hook';
import { collectRenderedFiberSnapshot } from './fiber';
import { highlightRenderEvents } from './highlight';
import { hideOverlay, showOverlay, updateOverlay, updateOverlayHighlight, updateOverlayTracking } from './overlay';
import type { ComponentSnapshot, ReactLensOptions } from './types';

export type Scanner = {
  start: () => void;
  stop: () => void;
};

export function createScanner(options: ReactLensOptions = {}): Scanner {
  let previous: ComponentSnapshot[] = [];
  let unsubscribe: (() => void) | null = null;
  let trackingEnabled = false;
  let highlightEnabled = true;

  function subscribe() {
    if (unsubscribe) {
      return;
    }

    unsubscribe = subscribeToCommits((commit) => {
      const collection = collectRenderedFiberSnapshot(commit.root);

      if (collection.skippedLensRoot) {
        return;
      }

      const current = collection.snapshots;
      const events = diffSnapshots(previous, current);
      previous = current;
      if (highlightEnabled) {
        highlightRenderEvents(events);
      }
      updateOverlay(events);
      options.onRenderEvents?.(events);
    });
  }

  function unsubscribeFromCommits() {
    unsubscribe?.();
    unsubscribe = null;
    previous = [];
  }

  function setTrackingEnabled(enabled: boolean) {
    trackingEnabled = enabled;
    updateOverlayTracking(enabled);

    if (enabled) {
      subscribe();
      return;
    }

    unsubscribeFromCommits();
  }

  function setHighlightEnabled(enabled: boolean) {
    highlightEnabled = enabled;
    updateOverlayHighlight(enabled);
  }

  return {
    start() {
      if (trackingEnabled) {
        return;
      }

      showOverlay({
        trackingEnabled: true,
        highlightEnabled,
        onTrackingChange: setTrackingEnabled,
        onHighlightChange: setHighlightEnabled,
      });
      setTrackingEnabled(true);
    },
    stop() {
      trackingEnabled = false;
      unsubscribeFromCommits();
      hideOverlay();
    },
  };
}
