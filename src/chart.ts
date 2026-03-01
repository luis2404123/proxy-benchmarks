import chalk from 'chalk';
import { BenchmarkReport } from './types';

/** Unicode block characters for building bar charts */
const BLOCKS = {
  full: '\u2588',
  seven_eighths: '\u2589',
  three_quarters: '\u258A',
  five_eighths: '\u258B',
  half: '\u258C',
  three_eighths: '\u258D',
  quarter: '\u258E',
  eighth: '\u258F',
  empty: ' ',
};

const SUB_BLOCKS = [
  BLOCKS.empty,
  BLOCKS.eighth,
  BLOCKS.quarter,
  BLOCKS.three_eighths,
  BLOCKS.half,
  BLOCKS.five_eighths,
  BLOCKS.three_quarters,
  BLOCKS.seven_eighths,
  BLOCKS.full,
];

/**
 * Build a horizontal bar of a given fractional width using Unicode sub-blocks.
 */
function buildBar(width: number, maxWidth: number, color: chalk.Chalk): string {
  if (width <= 0) return '';
  const scaledWidth = (width / maxWidth) * maxWidth;
  const fullBlocks = Math.floor(scaledWidth);
  const remainder = scaledWidth - fullBlocks;
  const subBlockIndex = Math.round(remainder * 8);

  let bar = BLOCKS.full.repeat(fullBlocks);
  if (subBlockIndex > 0 && subBlockIndex < 9) {
    bar += SUB_BLOCKS[subBlockIndex];
  }

  return color(bar);
}

/**
 * Color a value based on latency thresholds.
 */
function latencyColor(ms: number): chalk.Chalk {
  if (ms < 100) return chalk.green;
  if (ms < 300) return chalk.yellow;
  if (ms < 1000) return chalk.hex('#FFA500');
  return chalk.red;
}

/**
 * Color a value based on success rate thresholds.
 */
function successColor(rate: number): chalk.Chalk {
  if (rate >= 99) return chalk.green;
  if (rate >= 95) return chalk.yellow;
  if (rate >= 80) return chalk.hex('#FFA500');
  return chalk.red;
}

/**
 * Format a number with proper alignment and unit.
 */
function formatMs(ms: number): string {
  return `${ms.toFixed(1)}ms`.padStart(10);
}

function formatRate(rate: number): string {
  return `${rate.toFixed(1)}%`.padStart(8);
}

function formatRps(rps: number): string {
  return `${rps.toFixed(1)} req/s`.padStart(12);
}

/**
 * Render an ASCII latency distribution chart for a single report.
 */
export function renderLatencyChart(report: BenchmarkReport, width: number = 50): string {
  const lines: string[] = [];
  const title = `Latency Distribution: ${chalk.bold(report.proxy.label)}`;
  lines.push('');
  lines.push(title);
  lines.push(chalk.dim('-'.repeat(title.length + 10)));

  const stats = [
    { label: 'Min   ', value: report.latency.min },
    { label: 'p50   ', value: report.latency.p50 },
    { label: 'p95   ', value: report.latency.p95 },
    { label: 'p99   ', value: report.latency.p99 },
    { label: 'Max   ', value: report.latency.max },
  ];

  const maxValue = Math.max(...stats.map((s) => s.value), 1);

  for (const stat of stats) {
    const barWidth = (stat.value / maxValue) * width;
    const color = latencyColor(stat.value);
    const bar = buildBar(barWidth, width, color);
    lines.push(`  ${chalk.dim(stat.label)} ${bar} ${color(formatMs(stat.value))}`);
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * Render a comparison bar chart for multiple reports.
 */
export function renderComparisonChart(
  reports: BenchmarkReport[],
  width: number = 50
): string {
  const lines: string[] = [];

  // Latency comparison
  lines.push('');
  lines.push(chalk.bold.underline('Average Latency Comparison'));
  lines.push('');

  const maxLatency = Math.max(...reports.map((r) => r.latency.avg), 1);
  const maxLabelLen = Math.max(...reports.map((r) => r.proxy.label.length), 5);

  for (const report of reports) {
    const label = report.proxy.label.padEnd(maxLabelLen);
    const barWidth = (report.latency.avg / maxLatency) * width;
    const color = latencyColor(report.latency.avg);
    const bar = buildBar(barWidth, width, color);
    lines.push(`  ${chalk.cyan(label)} ${bar} ${color(formatMs(report.latency.avg))}`);
  }

  // Throughput comparison
  lines.push('');
  lines.push(chalk.bold.underline('Throughput Comparison'));
  lines.push('');

  const maxRps = Math.max(...reports.map((r) => r.requestsPerSecond), 1);

  for (const report of reports) {
    const label = report.proxy.label.padEnd(maxLabelLen);
    const barWidth = (report.requestsPerSecond / maxRps) * width;
    const bar = buildBar(barWidth, width, chalk.blue);
    lines.push(
      `  ${chalk.cyan(label)} ${bar} ${chalk.blue(formatRps(report.requestsPerSecond))}`
    );
  }

  // Success rate comparison
  lines.push('');
  lines.push(chalk.bold.underline('Success Rate Comparison'));
  lines.push('');

  for (const report of reports) {
    const label = report.proxy.label.padEnd(maxLabelLen);
    const barWidth = (report.successRate / 100) * width;
    const color = successColor(report.successRate);
    const bar = buildBar(barWidth, width, color);
    lines.push(
      `  ${chalk.cyan(label)} ${bar} ${color(formatRate(report.successRate))}`
    );
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * Render a simple histogram of individual request latencies.
 */
export function renderHistogram(
  report: BenchmarkReport,
  buckets: number = 10,
  width: number = 50
): string {
  const lines: string[] = [];
  const successful = report.timings.filter((t) => t.success);

  if (successful.length === 0) {
    return chalk.red('\n  No successful requests to chart.\n');
  }

  lines.push('');
  lines.push(chalk.bold(`Latency Histogram: ${report.proxy.label}`));
  lines.push(chalk.dim('-'.repeat(60)));

  const latencies = successful.map((t) => t.latencyMs).sort((a, b) => a - b);
  const minVal = latencies[0];
  const maxVal = latencies[latencies.length - 1];
  const range = maxVal - minVal || 1;
  const bucketSize = range / buckets;

  // Build bucket counts
  const bucketCounts: number[] = new Array(buckets).fill(0);
  for (const lat of latencies) {
    const idx = Math.min(Math.floor((lat - minVal) / bucketSize), buckets - 1);
    bucketCounts[idx]++;
  }

  const maxCount = Math.max(...bucketCounts, 1);

  for (let i = 0; i < buckets; i++) {
    const lo = minVal + i * bucketSize;
    const hi = lo + bucketSize;
    const count = bucketCounts[i];
    const barWidth = (count / maxCount) * width;
    const rangeLabel = `${lo.toFixed(0)}-${hi.toFixed(0)}ms`.padStart(16);
    const countLabel = `(${count})`.padStart(6);
    const color = latencyColor((lo + hi) / 2);
    const bar = buildBar(barWidth, width, color);
    lines.push(`  ${chalk.dim(rangeLabel)} ${bar} ${chalk.dim(countLabel)}`);
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * Render a geo-latency chart for regional comparisons.
 */
export function renderGeoChart(
  regions: { label: string; avgLatency: number; successRate: number }[],
  width: number = 50
): string {
  const lines: string[] = [];

  lines.push('');
  lines.push(chalk.bold.underline('Geographic Latency'));
  lines.push('');

  const maxLatency = Math.max(...regions.map((r) => r.avgLatency), 1);
  const maxLabelLen = Math.max(...regions.map((r) => r.label.length), 5);

  for (const region of regions) {
    const label = region.label.padEnd(maxLabelLen);
    const barWidth = (region.avgLatency / maxLatency) * width;
    const color = latencyColor(region.avgLatency);
    const bar = buildBar(barWidth, width, color);
    const rateStr = successColor(region.successRate)(` ${region.successRate.toFixed(0)}%`);
    lines.push(
      `  ${chalk.cyan(label)} ${bar} ${color(formatMs(region.avgLatency))}${rateStr}`
    );
  }

  lines.push('');
  return lines.join('\n');
}
