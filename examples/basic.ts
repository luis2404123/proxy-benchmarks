/**
 * Basic usage example - benchmark a single proxy.
 *
 * Usage:
 *   npx ts-node examples/basic.ts
 */

import { runBenchmark, parseProxyUrl } from '../src/benchmark';
import { formatReport } from '../src/reporter';
import { renderLatencyChart, renderHistogram } from '../src/chart';

async function main() {
  // Parse proxy URL into a config object
  const proxy = parseProxyUrl('http://user:pass@proxy.example.com:8080', 'My Proxy');

  // Run benchmark with custom options
  const report = await runBenchmark(
    proxy,
    {
      targetUrl: 'https://httpbin.org/get',
      requests: 20,
      concurrency: 5,
      timeout: 15000,
      method: 'GET',
    },
    (completed, total) => {
      process.stdout.write(`\rProgress: ${completed}/${total}`);
    }
  );

  console.log('\n');

  // Print formatted table report
  console.log(formatReport(report, 'table'));

  // Print latency distribution chart
  console.log(renderLatencyChart(report));

  // Print latency histogram
  console.log(renderHistogram(report));

  // Also available as JSON
  // console.log(formatReport(report, 'json'));

  // Or CSV for spreadsheet import
  // console.log(formatReport(report, 'csv'));

  // Or Markdown for documentation
  // console.log(formatReport(report, 'markdown'));
}

main().catch(console.error);
