#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { runBenchmark, runComparison, parseProxyUrl, defaultOptions } from './benchmark';
import { formatReport, formatComparison } from './reporter';
import { renderLatencyChart, renderComparisonChart, renderHistogram, renderGeoChart } from './chart';
import { OutputFormat } from './types';

const program = new Command();

program
  .name('proxy-bench')
  .description(
    chalk.cyan('Benchmark your proxies\' speed, latency, and reliability')
  )
  .version('1.0.0');

/**
 * `run` subcommand - benchmark a single proxy
 */
program
  .command('run')
  .description('Run a benchmark against a single proxy')
  .requiredOption('-p, --proxy <url>', 'Proxy URL (e.g., http://user:pass@host:port)')
  .option('-t, --target <url>', 'Target URL to request', defaultOptions.targetUrl)
  .option('-n, --requests <number>', 'Number of requests', String(defaultOptions.requests))
  .option('-c, --concurrency <number>', 'Concurrent connections', String(defaultOptions.concurrency))
  .option('--timeout <ms>', 'Request timeout in milliseconds', String(defaultOptions.timeout))
  .option('-m, --method <method>', 'HTTP method (GET, POST, HEAD)', defaultOptions.method)
  .option('--sequential', 'Run requests sequentially instead of concurrently', false)
  .option('--delay <ms>', 'Delay between sequential requests in ms', '0')
  .option('--expected-status <code>', 'Expected HTTP status code', '200')
  .option('-l, --label <name>', 'Label for this proxy in reports')
  .option('-o, --output <format>', 'Output format: table, json, csv, markdown', 'table')
  .option('--chart', 'Show ASCII latency charts', false)
  .option('--histogram', 'Show latency histogram', false)
  .action(async (opts) => {
    try {
      const proxy = parseProxyUrl(opts.proxy, opts.label);
      const options = {
        targetUrl: opts.target,
        requests: parseInt(opts.requests, 10),
        concurrency: parseInt(opts.concurrency, 10),
        timeout: parseInt(opts.timeout, 10),
        method: opts.method.toUpperCase() as 'GET' | 'POST' | 'HEAD',
        sequential: opts.sequential,
        delay: parseInt(opts.delay, 10),
        expectedStatus: parseInt(opts.expectedStatus, 10),
      };

      console.log('');
      console.log(
        chalk.cyan.bold('  proxy-bench') +
          chalk.dim(` v1.0.0 - Benchmarking ${proxy.label}`)
      );
      console.log(
        chalk.dim(`  Target: ${options.targetUrl} | ${options.requests} requests @ ${options.concurrency} concurrency`)
      );
      console.log('');

      const spinner = createSpinner(options.requests);

      const report = await runBenchmark(proxy, options, (completed, total) => {
        spinner.update(completed, total);
      });

      spinner.clear();

      const output = opts.output as OutputFormat;
      console.log(formatReport(report, output));

      if (opts.chart) {
        console.log(renderLatencyChart(report));
      }

      if (opts.histogram) {
        console.log(renderHistogram(report));
      }
    } catch (err: any) {
      console.error(chalk.red(`\n  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

/**
 * `compare` subcommand - benchmark and compare multiple proxies
 */
program
  .command('compare')
  .description('Compare benchmark results across multiple proxies')
  .requiredOption(
    '-p, --proxies <urls...>',
    'Proxy URLs to compare (space-separated)'
  )
  .option('-t, --target <url>', 'Target URL to request', defaultOptions.targetUrl)
  .option('-n, --requests <number>', 'Number of requests per proxy', String(defaultOptions.requests))
  .option('-c, --concurrency <number>', 'Concurrent connections', String(defaultOptions.concurrency))
  .option('--timeout <ms>', 'Request timeout in milliseconds', String(defaultOptions.timeout))
  .option('-m, --method <method>', 'HTTP method', defaultOptions.method)
  .option('--sequential', 'Run requests sequentially', false)
  .option('-o, --output <format>', 'Output format: table, json, csv, markdown', 'table')
  .option('--chart', 'Show ASCII comparison charts', false)
  .action(async (opts) => {
    try {
      const proxies = opts.proxies.map((url: string, i: number) =>
        parseProxyUrl(url, `Proxy ${i + 1}`)
      );

      const options = {
        targetUrl: opts.target,
        requests: parseInt(opts.requests, 10),
        concurrency: parseInt(opts.concurrency, 10),
        timeout: parseInt(opts.timeout, 10),
        method: opts.method.toUpperCase() as 'GET' | 'POST' | 'HEAD',
        sequential: opts.sequential,
      };

      console.log('');
      console.log(
        chalk.cyan.bold('  proxy-bench') +
          chalk.dim(` v1.0.0 - Comparing ${proxies.length} proxies`)
      );
      console.log(
        chalk.dim(`  Target: ${options.targetUrl} | ${options.requests} requests each`)
      );
      console.log('');

      const reports = await runComparison(proxies, options, (label, completed, total) => {
        process.stdout.write(
          `\r  ${chalk.dim('Benchmarking')} ${chalk.cyan(label)} ${chalk.dim(`[${completed}/${total}]`)}   `
        );
      });

      process.stdout.write('\r' + ' '.repeat(80) + '\r');

      const output = opts.output as OutputFormat;
      console.log(formatComparison(reports, output));

      if (opts.chart) {
        console.log(renderComparisonChart(reports));
      }
    } catch (err: any) {
      console.error(chalk.red(`\n  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

/**
 * `geo` subcommand - test proxy latency to different geographic targets
 */
program
  .command('geo')
  .description('Test proxy latency to different geographic endpoints')
  .requiredOption('-p, --proxy <url>', 'Proxy URL')
  .option(
    '-t, --targets <urls...>',
    'Target URLs representing different regions',
    [
      'https://httpbin.org/get',
      'https://eu.httpbin.org/get',
      'https://httpbin.org/get',
    ]
  )
  .option(
    '--labels <names...>',
    'Labels for each target region',
    ['US East', 'Europe', 'US West']
  )
  .option('-n, --requests <number>', 'Requests per target', '5')
  .option('--timeout <ms>', 'Request timeout', '30000')
  .option('-o, --output <format>', 'Output format: table, json, csv, markdown', 'table')
  .option('--chart', 'Show ASCII geo-latency chart', true)
  .action(async (opts) => {
    try {
      const proxy = parseProxyUrl(opts.proxy);
      const targets: string[] = opts.targets;
      const labels: string[] = opts.labels;
      const requests = parseInt(opts.requests, 10);
      const timeout = parseInt(opts.timeout, 10);

      console.log('');
      console.log(
        chalk.cyan.bold('  proxy-bench geo') +
          chalk.dim(` - Testing ${labels.length} regions via ${proxy.label}`)
      );
      console.log('');

      const regions: { label: string; avgLatency: number; successRate: number }[] = [];

      for (let i = 0; i < targets.length; i++) {
        const targetUrl = targets[i];
        const label = labels[i] || `Region ${i + 1}`;

        process.stdout.write(
          `  ${chalk.dim('Testing')} ${chalk.cyan(label)} ${chalk.dim(`(${targetUrl})`)}...`
        );

        const report = await runBenchmark(proxy, {
          targetUrl,
          requests,
          concurrency: 1,
          timeout,
          sequential: true,
        });

        regions.push({
          label,
          avgLatency: report.latency.avg,
          successRate: report.successRate,
        });

        console.log(chalk.green(' done'));
      }

      if (opts.output === 'json') {
        console.log(JSON.stringify(regions, null, 2));
      } else if (opts.output === 'csv') {
        console.log('region,avg_latency_ms,success_rate');
        for (const r of regions) {
          console.log(`"${r.label}",${r.avgLatency},${r.successRate}`);
        }
      } else {
        if (opts.chart) {
          console.log(renderGeoChart(regions));
        }
      }
    } catch (err: any) {
      console.error(chalk.red(`\n  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

/**
 * Simple inline progress indicator.
 */
function createSpinner(total: number) {
  const frames = ['|', '/', '-', '\\'];
  let frameIndex = 0;
  let interval: NodeJS.Timer | null = null;
  let currentCompleted = 0;

  interval = setInterval(() => {
    frameIndex = (frameIndex + 1) % frames.length;
    const frame = chalk.cyan(frames[frameIndex]);
    const pct = total > 0 ? Math.round((currentCompleted / total) * 100) : 0;
    process.stdout.write(
      `\r  ${frame} ${chalk.dim(`Progress: ${currentCompleted}/${total} (${pct}%)`)}`
    );
  }, 100);

  return {
    update(completed: number, _total: number) {
      currentCompleted = completed;
    },
    clear() {
      if (interval) {
        clearInterval(interval as unknown as number);
        interval = null;
      }
      process.stdout.write('\r' + ' '.repeat(60) + '\r');
    },
  };
}

program.parse(process.argv);
