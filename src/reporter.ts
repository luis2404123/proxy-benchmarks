import chalk from 'chalk';
import Table from 'cli-table3';
import { BenchmarkReport, OutputFormat } from './types';

/**
 * Format a single benchmark report as a colored CLI table.
 */
function formatTable(report: BenchmarkReport): string {
  const lines: string[] = [];

  lines.push('');
  lines.push(
    chalk.bold.cyan(`  Benchmark Report: ${report.proxy.label}`)
  );
  lines.push(chalk.dim(`  Target: ${report.options.targetUrl}`));
  lines.push(chalk.dim(`  ${report.startedAt} - ${report.completedAt}`));
  lines.push('');

  // Summary table
  const summaryTable = new Table({
    head: [
      chalk.white.bold('Metric'),
      chalk.white.bold('Value'),
    ],
    colWidths: [25, 35],
    style: { head: [], border: ['dim'] },
  });

  const successColor =
    report.successRate >= 99
      ? chalk.green
      : report.successRate >= 95
      ? chalk.yellow
      : chalk.red;

  summaryTable.push(
    ['Total Requests', chalk.white(report.totalRequests.toString())],
    ['Successful', chalk.green(report.successfulRequests.toString())],
    ['Failed', report.failedRequests > 0 ? chalk.red(report.failedRequests.toString()) : chalk.green('0')],
    ['Success Rate', successColor(`${report.successRate}%`)],
    ['Duration', chalk.white(`${report.durationMs.toFixed(0)}ms`)],
    ['Throughput', chalk.blue(`${report.requestsPerSecond} req/s`)],
    ['Data Transferred', chalk.white(formatBytes(report.totalBytes))],
    ['Transfer Rate', chalk.white(`${formatBytes(report.bytesPerSecond)}/s`)],
  );

  lines.push(summaryTable.toString());
  lines.push('');

  // Latency table
  const latencyTable = new Table({
    head: [
      chalk.white.bold('Latency'),
      chalk.white.bold('Min'),
      chalk.white.bold('Avg'),
      chalk.white.bold('p50'),
      chalk.white.bold('p95'),
      chalk.white.bold('p99'),
      chalk.white.bold('Max'),
      chalk.white.bold('StdDev'),
    ],
    style: { head: [], border: ['dim'] },
  });

  latencyTable.push([
    'Total',
    colorLatency(report.latency.min),
    colorLatency(report.latency.avg),
    colorLatency(report.latency.p50),
    colorLatency(report.latency.p95),
    colorLatency(report.latency.p99),
    colorLatency(report.latency.max),
    chalk.dim(`${report.latency.stddev}ms`),
  ]);

  latencyTable.push([
    'TTFB',
    colorLatency(report.ttfb.min),
    colorLatency(report.ttfb.avg),
    colorLatency(report.ttfb.p50),
    colorLatency(report.ttfb.p95),
    colorLatency(report.ttfb.p99),
    colorLatency(report.ttfb.max),
    chalk.dim(`${report.ttfb.stddev}ms`),
  ]);

  lines.push(latencyTable.toString());
  lines.push('');

  return lines.join('\n');
}

/**
 * Format a comparison of multiple reports as a colored CLI table.
 */
function formatComparisonTable(reports: BenchmarkReport[]): string {
  const lines: string[] = [];

  lines.push('');
  lines.push(chalk.bold.cyan('  Proxy Comparison'));
  lines.push('');

  const table = new Table({
    head: [
      chalk.white.bold('Proxy'),
      chalk.white.bold('Avg Latency'),
      chalk.white.bold('p95'),
      chalk.white.bold('p99'),
      chalk.white.bold('Throughput'),
      chalk.white.bold('Success'),
      chalk.white.bold('Requests'),
    ],
    style: { head: [], border: ['dim'] },
  });

  // Sort by average latency
  const sorted = [...reports].sort((a, b) => a.latency.avg - b.latency.avg);

  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i];
    const medal = i === 0 ? chalk.yellow(' *') : '';
    table.push([
      chalk.cyan(r.proxy.label) + medal,
      colorLatency(r.latency.avg),
      colorLatency(r.latency.p95),
      colorLatency(r.latency.p99),
      chalk.blue(`${r.requestsPerSecond} req/s`),
      colorSuccessRate(r.successRate),
      chalk.white(r.totalRequests.toString()),
    ]);
  }

  lines.push(table.toString());
  lines.push('');
  lines.push(chalk.dim('  * = fastest proxy'));
  lines.push('');

  return lines.join('\n');
}

/**
 * Format a report as JSON.
 */
function formatJson(report: BenchmarkReport): string {
  const { timings, ...summary } = report;
  return JSON.stringify(
    {
      ...summary,
      timings: timings.map(({ index, success, latencyMs, ttfbMs, statusCode, bodySize, error }) => ({
        index,
        success,
        latencyMs: Math.round(latencyMs * 100) / 100,
        ttfbMs: Math.round(ttfbMs * 100) / 100,
        statusCode,
        bodySize,
        ...(error && { error }),
      })),
    },
    null,
    2
  );
}

/**
 * Format a report as CSV.
 */
function formatCsv(report: BenchmarkReport): string {
  const lines: string[] = [];
  lines.push('index,success,latency_ms,ttfb_ms,status_code,body_size,error');

  for (const t of report.timings) {
    lines.push(
      [
        t.index,
        t.success,
        t.latencyMs.toFixed(2),
        t.ttfbMs.toFixed(2),
        t.statusCode,
        t.bodySize,
        t.error ? `"${t.error.replace(/"/g, '""')}"` : '',
      ].join(',')
    );
  }

  return lines.join('\n');
}

/**
 * Format a report as Markdown.
 */
function formatMarkdown(report: BenchmarkReport): string {
  const lines: string[] = [];

  lines.push(`# Benchmark Report: ${report.proxy.label}`);
  lines.push('');
  lines.push(`**Target:** ${report.options.targetUrl}  `);
  lines.push(`**Date:** ${report.startedAt}  `);
  lines.push(`**Requests:** ${report.totalRequests} (${report.options.concurrency} concurrent)  `);
  lines.push('');

  lines.push('## Summary');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('|--------|-------|');
  lines.push(`| Success Rate | ${report.successRate}% |`);
  lines.push(`| Throughput | ${report.requestsPerSecond} req/s |`);
  lines.push(`| Total Duration | ${report.durationMs.toFixed(0)}ms |`);
  lines.push(`| Data Transferred | ${formatBytes(report.totalBytes)} |`);
  lines.push('');

  lines.push('## Latency');
  lines.push('');
  lines.push('| Metric | Min | Avg | p50 | p95 | p99 | Max | StdDev |');
  lines.push('|--------|-----|-----|-----|-----|-----|-----|--------|');
  lines.push(
    `| Total | ${report.latency.min}ms | ${report.latency.avg}ms | ${report.latency.p50}ms | ${report.latency.p95}ms | ${report.latency.p99}ms | ${report.latency.max}ms | ${report.latency.stddev}ms |`
  );
  lines.push(
    `| TTFB | ${report.ttfb.min}ms | ${report.ttfb.avg}ms | ${report.ttfb.p50}ms | ${report.ttfb.p95}ms | ${report.ttfb.p99}ms | ${report.ttfb.max}ms | ${report.ttfb.stddev}ms |`
  );
  lines.push('');

  return lines.join('\n');
}

/**
 * Format a report in the specified output format.
 */
export function formatReport(
  report: BenchmarkReport,
  format: OutputFormat = 'table'
): string {
  switch (format) {
    case 'table':
      return formatTable(report);
    case 'json':
      return formatJson(report);
    case 'csv':
      return formatCsv(report);
    case 'markdown':
      return formatMarkdown(report);
    default:
      return formatTable(report);
  }
}

/**
 * Format multiple reports as a comparison in the specified format.
 */
export function formatComparison(
  reports: BenchmarkReport[],
  format: OutputFormat = 'table'
): string {
  switch (format) {
    case 'table':
      return formatComparisonTable(reports);
    case 'json':
      return JSON.stringify(
        reports.map(({ timings, ...summary }) => summary),
        null,
        2
      );
    case 'csv': {
      const lines = [
        'proxy,avg_latency,p50,p95,p99,throughput,success_rate,requests',
      ];
      for (const r of reports) {
        lines.push(
          [
            `"${r.proxy.label}"`,
            r.latency.avg,
            r.latency.p50,
            r.latency.p95,
            r.latency.p99,
            r.requestsPerSecond,
            r.successRate,
            r.totalRequests,
          ].join(',')
        );
      }
      return lines.join('\n');
    }
    case 'markdown': {
      const lines = [
        '# Proxy Comparison',
        '',
        '| Proxy | Avg Latency | p95 | p99 | Throughput | Success Rate |',
        '|-------|-------------|-----|-----|------------|--------------|',
      ];
      for (const r of reports) {
        lines.push(
          `| ${r.proxy.label} | ${r.latency.avg}ms | ${r.latency.p95}ms | ${r.latency.p99}ms | ${r.requestsPerSecond} req/s | ${r.successRate}% |`
        );
      }
      return lines.join('\n');
    }
    default:
      return formatComparisonTable(reports);
  }
}

/**
 * Color a latency value based on thresholds.
 */
function colorLatency(ms: number): string {
  const str = `${ms}ms`;
  if (ms < 100) return chalk.green(str);
  if (ms < 300) return chalk.yellow(str);
  if (ms < 1000) return chalk.hex('#FFA500')(str);
  return chalk.red(str);
}

/**
 * Color a success rate value based on thresholds.
 */
function colorSuccessRate(rate: number): string {
  const str = `${rate}%`;
  if (rate >= 99) return chalk.green(str);
  if (rate >= 95) return chalk.yellow(str);
  if (rate >= 80) return chalk.hex('#FFA500')(str);
  return chalk.red(str);
}

/**
 * Format bytes into a human-readable string.
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const value = bytes / Math.pow(1024, Math.min(i, units.length - 1));
  return `${value.toFixed(1)} ${units[Math.min(i, units.length - 1)]}`;
}
