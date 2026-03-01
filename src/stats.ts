import { LatencyStats, TimingResult } from './types';

/**
 * Calculate a specific percentile from a sorted array of numbers.
 */
export function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];

  const index = (p / 100) * (sortedValues.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;

  if (upper >= sortedValues.length) return sortedValues[sortedValues.length - 1];
  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight;
}

/**
 * Calculate the arithmetic mean of an array of numbers.
 */
export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * Calculate the median (p50) of an array of numbers.
 */
export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return percentile(sorted, 50);
}

/**
 * Calculate the standard deviation of an array of numbers.
 */
export function stddev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const squaredDiffs = values.map((v) => Math.pow(v - avg, 2));
  const variance = squaredDiffs.reduce((sum, v) => sum + v, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * Calculate the minimum value in an array.
 */
export function min(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.min(...values);
}

/**
 * Calculate the maximum value in an array.
 */
export function max(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.max(...values);
}

/**
 * Round a number to a specified number of decimal places.
 */
export function round(value: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Compute full latency statistics from an array of latency values.
 */
export function computeLatencyStats(values: number[]): LatencyStats {
  if (values.length === 0) {
    return {
      min: 0,
      max: 0,
      avg: 0,
      median: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      stddev: 0,
    };
  }

  const sorted = [...values].sort((a, b) => a - b);

  return {
    min: round(sorted[0]),
    max: round(sorted[sorted.length - 1]),
    avg: round(mean(values)),
    median: round(percentile(sorted, 50)),
    p50: round(percentile(sorted, 50)),
    p95: round(percentile(sorted, 95)),
    p99: round(percentile(sorted, 99)),
    stddev: round(stddev(values)),
  };
}

/**
 * Extract latency values from successful timing results and compute stats.
 */
export function computeStatsFromTimings(timings: TimingResult[]): {
  latency: LatencyStats;
  ttfb: LatencyStats;
} {
  const successful = timings.filter((t) => t.success);
  const latencies = successful.map((t) => t.latencyMs);
  const ttfbs = successful.map((t) => t.ttfbMs);

  return {
    latency: computeLatencyStats(latencies),
    ttfb: computeLatencyStats(ttfbs),
  };
}
