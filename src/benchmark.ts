import http from 'http';
import https from 'https';
import { URL } from 'url';
import { HttpProxyAgent } from 'http-proxy-agent';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { ProxyConfig, BenchmarkOptions, TimingResult, BenchmarkReport } from './types';
import { computeStatsFromTimings, round } from './stats';

/**
 * Parse a proxy URL string into a ProxyConfig object.
 */
export function parseProxyUrl(proxyUrl: string, label?: string): ProxyConfig {
  const url = new URL(proxyUrl);
  const protocol = url.protocol.replace(':', '') as ProxyConfig['protocol'];

  // Map socks:// to socks5://
  const normalizedProtocol =
    (protocol as string) === 'socks' ? 'socks5' : (protocol as ProxyConfig['protocol']);

  return {
    label: label || `${url.hostname}:${url.port}`,
    url: proxyUrl,
    protocol: normalizedProtocol,
    host: url.hostname,
    port: parseInt(url.port, 10) || (protocol === 'https' ? 443 : 1080),
    username: url.username || undefined,
    password: url.password || undefined,
  };
}

/**
 * Create an HTTP/HTTPS agent for the given proxy configuration.
 */
function createProxyAgent(proxy: ProxyConfig): http.Agent {
  const proxyUrl = proxy.url;

  switch (proxy.protocol) {
    case 'http':
      return new HttpProxyAgent(proxyUrl);
    case 'https':
      return new HttpsProxyAgent(proxyUrl);
    case 'socks4':
    case 'socks5':
      return new SocksProxyAgent(proxyUrl);
    default:
      throw new Error(`Unsupported proxy protocol: ${proxy.protocol}`);
  }
}

/**
 * Perform a single timed request through a proxy.
 */
async function timedRequest(
  proxy: ProxyConfig,
  options: BenchmarkOptions,
  index: number
): Promise<TimingResult> {
  const targetUrl = new URL(options.targetUrl);
  const agent = createProxyAgent(proxy);
  const httpModule = targetUrl.protocol === 'https:' ? https : http;

  const startTime = process.hrtime.bigint();
  const startedAt = Date.now();

  return new Promise<TimingResult>((resolve) => {
    const timeoutId = setTimeout(() => {
      resolve({
        index,
        success: false,
        latencyMs: Number(process.hrtime.bigint() - startTime) / 1e6,
        ttfbMs: 0,
        statusCode: 0,
        bodySize: 0,
        error: `Request timeout after ${options.timeout}ms`,
        startedAt,
        completedAt: Date.now(),
      });
    }, options.timeout);

    const req = httpModule.request(
      options.targetUrl,
      {
        method: options.method,
        agent,
        timeout: options.timeout,
        headers: {
          'User-Agent': 'proxy-bench/1.0.0',
          Accept: '*/*',
        },
      },
      (res) => {
        const ttfbTime = process.hrtime.bigint();
        const ttfbMs = Number(ttfbTime - startTime) / 1e6;

        let bodySize = 0;
        const chunks: Buffer[] = [];

        res.on('data', (chunk: Buffer) => {
          bodySize += chunk.length;
          chunks.push(chunk);
        });

        res.on('end', () => {
          clearTimeout(timeoutId);
          const endTime = process.hrtime.bigint();
          const latencyMs = Number(endTime - startTime) / 1e6;

          const statusCode = res.statusCode || 0;
          const isSuccess = options.expectedStatus
            ? statusCode === options.expectedStatus
            : statusCode >= 200 && statusCode < 400;

          resolve({
            index,
            success: isSuccess,
            latencyMs,
            ttfbMs,
            statusCode,
            bodySize,
            startedAt,
            completedAt: Date.now(),
            error: isSuccess ? undefined : `HTTP ${statusCode}`,
          });
        });

        res.on('error', (err) => {
          clearTimeout(timeoutId);
          const endTime = process.hrtime.bigint();
          resolve({
            index,
            success: false,
            latencyMs: Number(endTime - startTime) / 1e6,
            ttfbMs,
            statusCode: res.statusCode || 0,
            bodySize,
            error: err.message,
            startedAt,
            completedAt: Date.now(),
          });
        });
      }
    );

    req.on('error', (err) => {
      clearTimeout(timeoutId);
      const endTime = process.hrtime.bigint();
      resolve({
        index,
        success: false,
        latencyMs: Number(endTime - startTime) / 1e6,
        ttfbMs: 0,
        statusCode: 0,
        bodySize: 0,
        error: err.message,
        startedAt,
        completedAt: Date.now(),
      });
    });

    req.on('timeout', () => {
      req.destroy();
      clearTimeout(timeoutId);
      const endTime = process.hrtime.bigint();
      resolve({
        index,
        success: false,
        latencyMs: Number(endTime - startTime) / 1e6,
        ttfbMs: 0,
        statusCode: 0,
        bodySize: 0,
        error: `Socket timeout after ${options.timeout}ms`,
        startedAt,
        completedAt: Date.now(),
      });
    });

    req.end();
  });
}

/**
 * Sleep for a specified number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run requests sequentially with optional delay between each.
 */
async function runSequential(
  proxy: ProxyConfig,
  options: BenchmarkOptions,
  onProgress?: (completed: number, total: number) => void
): Promise<TimingResult[]> {
  const results: TimingResult[] = [];

  for (let i = 0; i < options.requests; i++) {
    const result = await timedRequest(proxy, options, i);
    results.push(result);
    onProgress?.(i + 1, options.requests);

    if (options.delay > 0 && i < options.requests - 1) {
      await sleep(options.delay);
    }
  }

  return results;
}

/**
 * Run requests concurrently in batches.
 */
async function runConcurrent(
  proxy: ProxyConfig,
  options: BenchmarkOptions,
  onProgress?: (completed: number, total: number) => void
): Promise<TimingResult[]> {
  const results: TimingResult[] = [];
  let completed = 0;

  // Process in batches of `concurrency` size
  for (let i = 0; i < options.requests; i += options.concurrency) {
    const batchSize = Math.min(options.concurrency, options.requests - i);
    const batch = Array.from({ length: batchSize }, (_, j) =>
      timedRequest(proxy, options, i + j).then((result) => {
        completed++;
        onProgress?.(completed, options.requests);
        return result;
      })
    );

    const batchResults = await Promise.all(batch);
    results.push(...batchResults);
  }

  return results;
}

/**
 * Default benchmark options.
 */
export const defaultOptions: BenchmarkOptions = {
  targetUrl: 'https://httpbin.org/get',
  requests: 10,
  concurrency: 5,
  timeout: 30000,
  method: 'GET',
  sequential: false,
  delay: 0,
  followRedirects: true,
  expectedStatus: 200,
};

/**
 * Run a complete benchmark for a single proxy.
 */
export async function runBenchmark(
  proxy: ProxyConfig,
  options: Partial<BenchmarkOptions> = {},
  onProgress?: (completed: number, total: number) => void
): Promise<BenchmarkReport> {
  const opts: BenchmarkOptions = { ...defaultOptions, ...options };
  const startedAt = new Date().toISOString();
  const benchStartTime = process.hrtime.bigint();

  const timings = opts.sequential
    ? await runSequential(proxy, opts, onProgress)
    : await runConcurrent(proxy, opts, onProgress);

  const benchEndTime = process.hrtime.bigint();
  const completedAt = new Date().toISOString();
  const durationMs = Number(benchEndTime - benchStartTime) / 1e6;

  const successfulRequests = timings.filter((t) => t.success).length;
  const failedRequests = timings.length - successfulRequests;
  const totalBytes = timings.reduce((sum, t) => sum + t.bodySize, 0);
  const { latency, ttfb } = computeStatsFromTimings(timings);

  return {
    proxy,
    options: opts,
    totalRequests: timings.length,
    successfulRequests,
    failedRequests,
    successRate: round((successfulRequests / timings.length) * 100, 1),
    latency,
    ttfb,
    requestsPerSecond: round(timings.length / (durationMs / 1000)),
    bytesPerSecond: round(totalBytes / (durationMs / 1000)),
    totalBytes,
    durationMs: round(durationMs),
    timings,
    startedAt,
    completedAt,
  };
}

/**
 * Run benchmarks for multiple proxies (for comparison).
 */
export async function runComparison(
  proxies: ProxyConfig[],
  options: Partial<BenchmarkOptions> = {},
  onProgress?: (proxyLabel: string, completed: number, total: number) => void
): Promise<BenchmarkReport[]> {
  const reports: BenchmarkReport[] = [];

  for (const proxy of proxies) {
    const report = await runBenchmark(proxy, options, (completed, total) => {
      onProgress?.(proxy.label, completed, total);
    });
    reports.push(report);
  }

  return reports;
}
