import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, disable, enable, isEnabled, resetForTests } from './lifecycle';

describe('lifecycle', () => {
  beforeEach(() => {
    resetForTests();
  });

  it('starts disabled until enabled', () => {
    expect(isEnabled()).toBe(false);

    enable();

    expect(isEnabled()).toBe(true);
  });

  it('can be disabled after enabling', () => {
    enable();
    disable();

    expect(isEnabled()).toBe(false);
  });

  it('accepts enabled false through configure', () => {
    configure({ enabled: false });

    expect(isEnabled()).toBe(false);
  });

  it('accepts enabled true through configure', () => {
    configure({ enabled: true });

    expect(isEnabled()).toBe(true);
  });

  it('runs start and stop callbacks once', () => {
    const start = vi.fn();
    const stop = vi.fn();

    configure({ onStart: start, onStop: stop });
    enable();
    enable();
    disable();
    disable();

    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
