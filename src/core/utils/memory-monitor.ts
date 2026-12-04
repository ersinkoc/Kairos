/**
 * Advanced Memory Monitoring System
 * Provides real-time memory usage tracking and alerting
 */

// Simple EventEmitter implementation (Node.js-compatible)
class EventEmitter {
  private events: Map<string | symbol, Array<(...args: any[]) => void>> = new Map();

  on(event: string | symbol, listener: (...args: any[]) => void): this {
    // BUG FIX (BUG-002): Avoid non-null assertion by storing result
    let listeners = this.events.get(event);
    if (!listeners) {
      listeners = [];
      this.events.set(event, listeners);
    }
    listeners.push(listener);
    return this;
  }

  off(event: string | symbol, listener: (...args: any[]) => void): this {
    const listeners = this.events.get(event);
    if (listeners) {
      const index = listeners.indexOf(listener);
      if (index !== -1) {
        listeners.splice(index, 1);
      }
    }
    return this;
  }

  removeAllListeners(event?: string | symbol): this {
    if (event === undefined) {
      this.events.clear();
    } else {
      this.events.delete(event);
    }
    return this;
  }

  emit(event: string | symbol, ...args: any[]): boolean {
    const listeners = this.events.get(event);
    if (!listeners || listeners.length === 0) {
      return false;
    }
    listeners.forEach((listener) => listener(...args));
    return true;
  }

  /**
   * Emit from a background path (the monitoring timer), where no caller can
   * catch a listener error: each error, or a listener's rejected promise, is
   * reported with console.error and the remaining listeners still run.
   */
  protected emitInBackground(event: string, ...args: any[]): void {
    const listeners = this.events.get(event);
    if (!listeners) return;
    const report = (error: unknown): void => {
      console.error(`Kairos: MemoryMonitor "${event}" listener failed:`, error);
    };
    for (const listener of [...listeners]) {
      try {
        const result: unknown = listener(...args);
        if (
          result !== null &&
          typeof result === 'object' &&
          typeof (result as PromiseLike<unknown>).then === 'function'
        ) {
          (result as PromiseLike<unknown>).then(undefined, report);
        }
      } catch (error) {
        report(error);
      }
    }
  }
}

// Type declarations for Node.js globals (only available in Node.js runtime)
declare const process: any;
declare const global: any;

export interface MemorySnapshot {
  timestamp: number;
  rss: number;
  heapTotal: number;
  heapUsed: number;
  external: number;
  arrayBuffers: number;
  heapLimit?: number;
}

export interface MemoryAlert {
  type: 'warning' | 'critical' | 'emergency';
  message: string;
  threshold: number;
  current: number;
  timestamp: number;
}

export interface MemoryThresholds {
  heapUsed?: { warning: number; critical: number; emergency: number };
  rss?: { warning: number; critical: number; emergency: number };
  heapGrowthRate?: { warning: number; critical: number; emergency: number };
}

export class MemoryMonitor extends EventEmitter {
  private snapshots: MemorySnapshot[] = [];
  private maxSnapshots: number;
  private monitoring: boolean = false;
  private interval: any = null; // NodeJS.Timeout type not available, use any
  private thresholds: MemoryThresholds;
  private lastHeapUsed: number = 0;
  private checkInterval: number;

  constructor(options?: {
    maxSnapshots?: number;
    checkInterval?: number;
    thresholds?: MemoryThresholds;
  }) {
    super();

    this.maxSnapshots = options?.maxSnapshots || 100;
    this.checkInterval = options?.checkInterval || 1000; // 1 second
    this.thresholds = {
      heapUsed: {
        warning: 200, // 200MB
        critical: 400, // 400MB
        emergency: 600, // 600MB
      },
      rss: {
        warning: 300, // 300MB
        critical: 500, // 500MB
        emergency: 800, // 800MB
      },
      heapGrowthRate: {
        warning: 10, // 10MB per check
        critical: 20, // 20MB per check
        emergency: 50, // 50MB per check
      },
      ...options?.thresholds,
    };
  }

  private takeSnapshot(): MemorySnapshot {
    // BUG FIX (BUG-001): Check for Node.js environment before accessing process
    // Browser environments don't have process.memoryUsage()
    const memUsage =
      typeof process !== 'undefined' && typeof process.memoryUsage === 'function'
        ? process.memoryUsage()
        : {
            rss: 0,
            heapTotal: 0,
            heapUsed: 0,
            external: 0,
            arrayBuffers: 0,
          };

    const snapshot: MemorySnapshot = {
      timestamp: Date.now(),
      rss: memUsage.rss / 1024 / 1024, // MB
      heapTotal: memUsage.heapTotal / 1024 / 1024, // MB
      heapUsed: memUsage.heapUsed / 1024 / 1024, // MB
      external: memUsage.external / 1024 / 1024, // MB
      arrayBuffers: memUsage.arrayBuffers / 1024 / 1024, // MB
    };

    // Add to snapshots array (maintain max size)
    this.snapshots.push(snapshot);
    if (this.snapshots.length > this.maxSnapshots) {
      this.snapshots.shift();
    }

    return snapshot;
  }

  private checkThresholds(snapshot: MemorySnapshot): MemoryAlert[] {
    const alerts: MemoryAlert[] = [];

    // Check heap usage
    if (this.thresholds.heapUsed) {
      const { warning, critical, emergency } = this.thresholds.heapUsed;

      if (snapshot.heapUsed >= emergency) {
        alerts.push({
          type: 'emergency',
          message: `Heap usage critically high: ${snapshot.heapUsed.toFixed(2)}MB`,
          threshold: emergency,
          current: snapshot.heapUsed,
          timestamp: snapshot.timestamp,
        });
      } else if (snapshot.heapUsed >= critical) {
        alerts.push({
          type: 'critical',
          message: `Heap usage very high: ${snapshot.heapUsed.toFixed(2)}MB`,
          threshold: critical,
          current: snapshot.heapUsed,
          timestamp: snapshot.timestamp,
        });
      } else if (snapshot.heapUsed >= warning) {
        alerts.push({
          type: 'warning',
          message: `Heap usage elevated: ${snapshot.heapUsed.toFixed(2)}MB`,
          threshold: warning,
          current: snapshot.heapUsed,
          timestamp: snapshot.timestamp,
        });
      }
    }

    // Check RSS
    if (this.thresholds.rss) {
      const { warning, critical, emergency } = this.thresholds.rss;

      if (snapshot.rss >= emergency) {
        alerts.push({
          type: 'emergency',
          message: `RSS critically high: ${snapshot.rss.toFixed(2)}MB`,
          threshold: emergency,
          current: snapshot.rss,
          timestamp: snapshot.timestamp,
        });
      } else if (snapshot.rss >= critical) {
        alerts.push({
          type: 'critical',
          message: `RSS very high: ${snapshot.rss.toFixed(2)}MB`,
          threshold: critical,
          current: snapshot.rss,
          timestamp: snapshot.timestamp,
        });
      } else if (snapshot.rss >= warning) {
        alerts.push({
          type: 'warning',
          message: `RSS elevated: ${snapshot.rss.toFixed(2)}MB`,
          threshold: warning,
          current: snapshot.rss,
          timestamp: snapshot.timestamp,
        });
      }
    }

    // Check heap growth rate
    if (this.thresholds.heapGrowthRate && this.lastHeapUsed > 0) {
      const growth = snapshot.heapUsed - this.lastHeapUsed;
      const { warning, critical, emergency } = this.thresholds.heapGrowthRate;

      if (growth >= emergency) {
        alerts.push({
          type: 'emergency',
          message: `Rapid heap growth: ${growth.toFixed(2)}MB in ${this.checkInterval}ms`,
          threshold: emergency,
          current: growth,
          timestamp: snapshot.timestamp,
        });
      } else if (growth >= critical) {
        alerts.push({
          type: 'critical',
          message: `High heap growth: ${growth.toFixed(2)}MB in ${this.checkInterval}ms`,
          threshold: critical,
          current: growth,
          timestamp: snapshot.timestamp,
        });
      } else if (growth >= warning) {
        alerts.push({
          type: 'warning',
          message: `Heap growth detected: ${growth.toFixed(2)}MB in ${this.checkInterval}ms`,
          threshold: warning,
          current: growth,
          timestamp: snapshot.timestamp,
        });
      }
    }

    this.lastHeapUsed = snapshot.heapUsed;
    return alerts;
  }

  private monitor(): void {
    const snapshot = this.takeSnapshot();
    const alerts = this.checkThresholds(snapshot);

    // Emit alerts (this runs from the monitoring timer: listener errors are reported)
    for (const alert of alerts) {
      this.emitInBackground('alert', alert);

      if (alert.type === 'emergency') {
        this.emitInBackground('emergency', alert);
      } else if (alert.type === 'critical') {
        this.emitInBackground('critical', alert);
      }
    }

    // Emit snapshot
    this.emitInBackground('snapshot', snapshot);
  }

  start(): void {
    if (this.monitoring) {
      return;
    }

    this.monitoring = true;
    this.interval = setInterval(() => {
      this.monitor();
    }, this.checkInterval);
    // Monitoring must never keep a Node.js process alive on its own.
    if (this.interval && typeof this.interval.unref === 'function') {
      this.interval.unref();
    }

    this.emit('started');
  }

  stop(): void {
    if (!this.monitoring) {
      return;
    }

    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }

    this.monitoring = false;
    this.emit('stopped');
  }

  isMonitoring(): boolean {
    return this.monitoring;
  }

  getSnapshots(count?: number): MemorySnapshot[] {
    if (count) {
      return this.snapshots.slice(-count);
    }
    return [...this.snapshots];
  }

  getLatestSnapshot(): MemorySnapshot | null {
    return this.snapshots.length > 0 ? this.snapshots[this.snapshots.length - 1]! : null;
  }

  getStats() {
    if (this.snapshots.length === 0) {
      return null;
    }

    const heapUsages = this.snapshots.map((s) => s.heapUsed);
    const rssUsages = this.snapshots.map((s) => s.rss);

    // BUG FIX (BUG-E07): Defensive check to prevent division by zero
    // Although snapshots.length > 0 is checked above, this adds safety
    const count = Math.max(heapUsages.length, 1);

    return {
      snapshotCount: this.snapshots.length,
      monitoring: this.monitoring,
      checkInterval: this.checkInterval,
      timeRange: {
        start: this.snapshots[0]!.timestamp,
        end: this.snapshots[this.snapshots.length - 1]!.timestamp,
        duration:
          this.snapshots[this.snapshots.length - 1]!.timestamp - this.snapshots[0]!.timestamp,
      },
      heap: {
        current: this.snapshots[this.snapshots.length - 1]!.heapUsed,
        min: Math.min(...heapUsages),
        max: Math.max(...heapUsages),
        avg: heapUsages.reduce((sum, val) => sum + val, 0) / count,
        growth: this.snapshots[this.snapshots.length - 1]!.heapUsed - this.snapshots[0]!.heapUsed,
      },
      rss: {
        current: this.snapshots[this.snapshots.length - 1]!.rss,
        min: Math.min(...rssUsages),
        max: Math.max(...rssUsages),
        avg: rssUsages.reduce((sum, val) => sum + val, 0) / count,
        growth: this.snapshots[this.snapshots.length - 1]!.rss - this.snapshots[0]!.rss,
      },
    };
  }

  clearSnapshots(): void {
    this.snapshots = [];
    this.lastHeapUsed = 0;
    this.emit('cleared');
  }

  updateThresholds(newThresholds: Partial<MemoryThresholds>): void {
    this.thresholds = { ...this.thresholds, ...newThresholds };
    this.emit('thresholds-updated', this.thresholds);
  }

  getThresholds(): MemoryThresholds {
    return { ...this.thresholds };
  }

  // Utility method to force garbage collection if available
  forceGC(): boolean {
    // BUG FIX (BUG-001): Check for both global object and gc function
    // Browser environments may not have global or global.gc
    if (typeof global !== 'undefined' && typeof global.gc === 'function') {
      global.gc();
      this.emit('gc-forced');
      return true;
    }
    return false;
  }

  // Memory leak detection
  detectMemoryLeaks(windowSize: number = 10, threshold: number = 5): boolean {
    if (this.snapshots.length < windowSize) {
      return false;
    }

    const recent = this.snapshots.slice(-windowSize);
    const heapUsages = recent.map((s) => s.heapUsed);

    // BUG FIX (BUG-001): Additional safety check for minimum data points
    if (heapUsages.length < 2) {
      return false;
    }

    // Check if memory is consistently growing
    let growingCount = 0;
    for (let i = 1; i < heapUsages.length; i++) {
      if (heapUsages[i]! > heapUsages[i - 1]!) {
        growingCount++;
      }
    }

    // BUG FIX (BUG-001): Protect against division by zero
    const growthRatio = growingCount / Math.max(heapUsages.length - 1, 1);
    const totalGrowth = heapUsages[heapUsages.length - 1]! - heapUsages[0]!;

    const isLeaking = growthRatio > 0.7 && totalGrowth > threshold;

    if (isLeaking) {
      this.emit('memory-leak-detected', {
        windowSize,
        growthRatio,
        totalGrowth,
        duration: recent[recent.length - 1]!.timestamp - recent[0]!.timestamp,
      });
    }

    return isLeaking;
  }
}

// Global memory monitor instance
export const globalMemoryMonitor = new MemoryMonitor();
