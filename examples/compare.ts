/**
 * Comparison example - benchmark multiple proxies side by side.
 *
 * Usage:
 *   npx ts-node examples/compare.ts
 */

import { runComparison, parseProxyUrl } from '../src/benchmark';
import { formatComparison } from '../src/reporter';
import { renderComparisonChart } from '../src/chart';

async function main() {
  // Define proxies to compare
  const proxies = [
    parseProxyUrl('http://user:pass@us-east.proxy.example.com:8080', 'US East'),
    parseProxyUrl('http://user:pass@eu-west.proxy.example.com:8080', 'EU West'),
    parseProxyUrl('socks5://user:pass@socks.proxy.example.com:1080', 'SOCKS5'),
  ];

  console.log('Benchmarking 3 proxies...\n');

  // Run comparison benchmark
  const reports = await runComparison(
    proxies,
    {
      targetUrl: 'https://httpbin.org/get',
      requests: 15,
      concurrency: 3,
      timeout: 20000,
    },
    (label, completed, total) => {
      process.stdout.write(`\r  Testing ${label}: ${completed}/${total}`);
    }
  );

  console.log('\n');

  // Print comparison table
  console.log(formatComparison(reports, 'table'));

  // Print visual comparison charts
  console.log(renderComparisonChart(reports));

  // Export as Markdown for documentation
  // console.log(formatComparison(reports, 'markdown'));

  // Export as JSON for further analysis
  // console.log(formatComparison(reports, 'json'));
}

main().catch(console.error);
