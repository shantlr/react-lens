import { createScanner, type Scanner } from './scanner';
import type { ReactLensOptions } from './types';

let enabled = false;
let options: ReactLensOptions = {};
let scanner: Scanner | null = null;

export function configure(nextOptions: ReactLensOptions = {}): void {
  options = { ...options, ...nextOptions };

  if (enabled) {
    scanner?.stop();
    scanner = createScanner(options);
    scanner.start();
  }

  if (nextOptions.enabled === true) {
    enable();
  }

  if (nextOptions.enabled === false) {
    disable();
  }
}

export function enable(): void {
  if (enabled) {
    return;
  }

  enabled = true;
  scanner = createScanner(options);
  scanner.start();
  options.onStart?.();
}

export function disable(): void {
  if (!enabled) {
    return;
  }

  enabled = false;
  scanner?.stop();
  scanner = null;
  options.onStop?.();
}

export function isEnabled(): boolean {
  return enabled;
}

export function resetForTests(): void {
  scanner?.stop();
  scanner = null;
  enabled = false;
  options = {};
}
