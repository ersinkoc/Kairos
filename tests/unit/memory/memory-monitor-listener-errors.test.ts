/**
 * Regression tests for the 2026-12-04 callback-error sweep (F31). MemoryMonitor
 * emits 'alert' / 'emergency' / 'critical' / 'snapshot' from its timer, where no
 * caller can catch a listener error: the error is reported with console.error
 * and the other listeners and events of that check still run.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MemoryMonitor } from '../../../src/index.js';

// Thresholds of 0 MB: every check raises an 'emergency' alert.
const alwaysEmergency = { heapUsed: { warning: 0, critical: 0, emergency: 0 } };

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('MemoryMonitor listener errors on the monitoring timer', () => {
  test('a throwing listener is reported and does not stop the check', () => {
    vi.useFakeTimers();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const monitor = new MemoryMonitor({ checkInterval: 50, thresholds: alwaysEmergency });
    const seen: string[] = [];
    monitor.on('alert', () => {
      throw new Error('listener boom');
    });
    monitor.on('alert', () => seen.push('alert'));
    monitor.on('emergency', () => seen.push('emergency'));
    monitor.on('snapshot', () => seen.push('snapshot'));

    monitor.start();
    expect(() => vi.advanceTimersByTime(50)).not.toThrow();
    monitor.stop();

    expect(seen).toContain('alert');
    expect(seen).toContain('emergency');
    expect(seen).toContain('snapshot');
    expect(errors).toHaveBeenCalledWith(
      'Kairos: MemoryMonitor "alert" listener failed:',
      expect.objectContaining({ message: 'listener boom' })
    );
  });

  test("a listener's rejected promise is reported, not left unhandled", async () => {
    vi.useFakeTimers();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const monitor = new MemoryMonitor({ checkInterval: 50 });
    monitor.on('snapshot', async () => {
      throw new Error('async boom');
    });

    monitor.start();
    vi.advanceTimersByTime(50);
    monitor.stop();
    vi.useRealTimers();
    await Promise.resolve();

    expect(errors).toHaveBeenCalledWith(
      'Kairos: MemoryMonitor "snapshot" listener failed:',
      expect.objectContaining({ message: 'async boom' })
    );
  });

  test('emits called by the user still throw like Node EventEmitter (control)', () => {
    const monitor = new MemoryMonitor();
    monitor.on('cleared', () => {
      throw new Error('user-called');
    });
    expect(() => monitor.clearSnapshots()).toThrow('user-called');
  });
});
