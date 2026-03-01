/**
 * Proxy protocol types supported by the benchmark tool.
 */
export type ProxyProtocol = 'http' | 'https' | 'socks4' | 'socks5';

/**
 * Configuration for a single proxy to benchmark.
 */
export interface ProxyConfig {
  /** Display label for this proxy in reports */
  label: string;
  /** Full proxy URL (e.g., http://user:pass@host:port) */
  url: string;
  /** Proxy protocol */
  protocol: ProxyProtocol;
  /** Proxy host */
  host: string;
  /** Proxy port */
  port: number;
  /** Optional authentication username */
  username?: string;
  /** Optional authentication password */
  password?: string;
}

/**
 * Options controlling how the benchmark is executed.
 */
export interface BenchmarkOptions {
  /** Target URL to request through the proxy */
  targetUrl: string;
  /** Number of requests to send */
  requests: number;
  /** Number of concurrent connections */
  concurrency: number;
  /** Request timeout in milliseconds */
  timeout: number;
  /** HTTP method to use */
  method: 'GET' | 'POST' | 'HEAD';
  /** Whether to run requests sequentially instead of concurrently */
  sequential: boolean;
  /** Delay between sequential requests in milliseconds */
  delay: number;
  /** Whether to follow redirects */
  followRedirects: boolean;
  /** Expected HTTP status code for success */
  expectedStatus: number;
}

/**
 * Timing result for a single proxied request.
 */
export interface TimingResult {
  /** Request index (0-based) */
  index: number;
  /** Whether the request succeeded */
  success: boolean;
  /** Total latency in milliseconds */
  latencyMs: number;
  /** Time to first byte in milliseconds */
  ttfbMs: number;
  /** HTTP status code received (0 if connection failed) */
  statusCode: number;
  /** Response body size in bytes */
  bodySize: number;
  /** Error message if the request failed */
  error?: string;
  /** Timestamp when the request started */
  startedAt: number;
  /** Timestamp when the request completed */
  completedAt: number;
}

/**
 * Statistical summary of latency measurements.
 */
export interface LatencyStats {
  /** Minimum latency in ms */
  min: number;
  /** Maximum latency in ms */
  max: number;
  /** Mean (average) latency in ms */
  avg: number;
  /** Median (p50) latency in ms */
  median: number;
  /** 50th percentile latency in ms */
  p50: number;
  /** 95th percentile latency in ms */
  p95: number;
  /** 99th percentile latency in ms */
  p99: number;
  /** Standard deviation in ms */
  stddev: number;
}

/**
 * Complete benchmark report for a single proxy.
 */
export interface BenchmarkReport {
  /** Proxy configuration used */
  proxy: ProxyConfig;
  /** Benchmark options used */
  options: BenchmarkOptions;
  /** Total number of requests sent */
  totalRequests: number;
  /** Number of successful requests */
  successfulRequests: number;
  /** Number of failed requests */
  failedRequests: number;
  /** Success rate as a percentage (0-100) */
  successRate: number;
  /** Latency statistics for successful requests */
  latency: LatencyStats;
  /** TTFB statistics for successful requests */
  ttfb: LatencyStats;
  /** Requests per second (throughput) */
  requestsPerSecond: number;
  /** Average bytes transferred per second */
  bytesPerSecond: number;
  /** Total bytes transferred */
  totalBytes: number;
  /** Total benchmark duration in milliseconds */
  durationMs: number;
  /** Individual timing results */
  timings: TimingResult[];
  /** ISO timestamp when the benchmark started */
  startedAt: string;
  /** ISO timestamp when the benchmark completed */
  completedAt: string;
}

/**
 * Supported output formats for reports.
 */
export type OutputFormat = 'table' | 'json' | 'csv' | 'markdown';

/**
 * Result of a geo-latency test across multiple regions.
 */
export interface GeoResult {
  /** Region label */
  region: string;
  /** Target URL tested */
  targetUrl: string;
  /** Average latency in ms */
  avgLatency: number;
  /** Success rate percentage */
  successRate: number;
  /** Number of requests */
  requests: number;
}
