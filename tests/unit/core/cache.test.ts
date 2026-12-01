import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  LRUCache,
  createDateCache,
  createHolidayCache,
  memoize,
  memoizeDate,
  memoizeExpensive,
} from '../../../src/core/utils/cache.js';

describe('LRUCache', () => {
  test('rejects a size that is not a positive integer', () => {
    expect(() => new LRUCache(0)).toThrow('maxSize must be a positive integer');
    expect(() => new LRUCache(-1)).toThrow('maxSize must be a positive integer');
    expect(() => new LRUCache(1.5)).toThrow('maxSize must be a positive integer');
  });

  test('evicts the least recently used entry and tracks hits and misses', () => {
    const cache = new LRUCache<string, number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1); // 'a' is now most recently used
    cache.set('c', 3); // evicts 'b'
    expect(cache.has('b')).toBe(false);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.has('a')).toBe(true);
    expect(cache.size()).toBe(2);
    expect(cache.getStats()).toEqual({ size: 2, maxSize: 2, hits: 1, misses: 1, hitRate: 0.5 });
  });

  test('updating an existing key does not evict', () => {
    const cache = new LRUCache<string, number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('a', 10);
    expect(cache.size()).toBe(2);
    expect(cache.get('a')).toBe(10);
    expect(cache.get('b')).toBe(2);
  });

  test('batch operations, cleanup, delete and clear', () => {
    const cache = new LRUCache<string, number>(10);
    expect(cache.getHitRate()).toBe(0);
    cache.setMultiple([
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ]);
    expect(Array.from(cache.getMultiple(['a', 'x', 'c']).entries())).toEqual([
      ['a', 1],
      ['c', 3],
    ]);
    cache.cleanup((_key, value) => value === 2);
    expect(cache.has('b')).toBe(false);
    expect(cache.delete('a')).toBe(true);
    expect(cache.delete('a')).toBe(false);
    cache.clear();
    expect(cache.getStats()).toEqual({ size: 0, maxSize: 10, hits: 0, misses: 0, hitRate: 0 });
  });

  test('factory helpers', () => {
    expect(createDateCache().getStats().maxSize).toBe(10000);
    expect(createHolidayCache().getStats().maxSize).toBe(5000);
  });
});

describe('memoize', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('caches by the JSON of the arguments by default', () => {
    const fn = vi.fn((a: number, b: number) => a + b);
    const memo = memoize(fn);
    expect(memo(1, 2)).toBe(3);
    expect(memo(1, 2)).toBe(3);
    expect(memo(2, 2)).toBe(4);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('uses a custom key generator', () => {
    const fn = vi.fn((value: { id: number; extra: number }) => value.id * 10);
    const memo = memoize(fn, (value) => String(value.id));
    expect(memo({ id: 1, extra: 1 })).toBe(10);
    expect(memo({ id: 1, extra: 2 })).toBe(10);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('recomputes entries older than the TTL', () => {
    vi.useFakeTimers({ now: new Date(2024, 0, 1) });
    const fn = vi.fn((n: number) => n * 2);
    const memo = memoize(fn, undefined, { ttl: 1000, maxSize: 5 });
    expect(memo(1)).toBe(2);
    vi.advanceTimersByTime(500);
    expect(memo(1)).toBe(2);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(memo(1)).toBe(2);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('memoizeDate and memoizeExpensive cache results', () => {
    const fn = vi.fn((n: number) => n + 1);
    const byDate = memoizeDate(fn);
    const expensive = memoizeExpensive(fn, (n) => `k${n}`);
    expect(byDate(1)).toBe(2);
    expect(byDate(1)).toBe(2);
    expect(expensive(5)).toBe(6);
    expect(expensive(5)).toBe(6);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
