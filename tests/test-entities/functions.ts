/**
 * Test target functions for exercising a worker-based RPC layer
 * (e.g. achi-rpc). These are meant to be exposed on the worker side
 * (node:worker_threads or a browser Web Worker) via whatever your
 * library's binding mechanism is (e.g. an `@RPCInstance` decorator,
 * `exposeRPC(...)`, etc). Adjust the export shape below to match
 * however you actually register handlers.
 */

// ---------------------------------------------------------------------------
// Basic call patterns
// ---------------------------------------------------------------------------

/** Simple synchronous call - sanity check for the request/response round trip. */
export function add(a: number, b: number): number {
  return a + b;
}

/** Exercises async resolution and timing/ordering of concurrent calls. */
export async function asyncDelay(ms: number, value: string): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, ms));
  return value;
}

/** Confirms errors thrown inside the worker propagate back as rejections. */
export function throwsError(message: string): never {
  throw new Error(message);
}

/** Confirms errors thrown inside an async function also propagate. */
export async function asyncThrowsError(message: string): Promise<never> {
  await new Promise((resolve) => setTimeout(resolve, 5));
  throw new Error(message);
}

/** CPU-bound work, useful for confirming calls actually run off the caller thread. */
export function fibonacci(n: number): number {
  if (n <= 1) return n;
  let a = 0;
  let b = 1;
  for (let i = 2; i <= n; i++) {
    [a, b] = [b, a + b];
  }
  return b;
}

/** Structured-clone round trip for plain objects/arrays (non-transferable). */
export function processRecord(record: { id: number; tags: string[] }): {
  id: number;
  tagCount: number;
  tags: string[];
} {
  return {
    id: record.id,
    tagCount: record.tags.length,
    tags: record.tags.map((t) => t.toUpperCase()),
  };
}

/** Multiple args of mixed types, to check argument marshalling order. */
export function formatSummary(
  name: string,
  count: number,
  active: boolean,
): string {
  return `${name}: ${count} item(s), active=${active}`;
}

/** No-arg call, useful for a minimal smoke test. */
export function ping(): "pong" {
  return "pong";
}

// ---------------------------------------------------------------------------
// Transferable object functions
// ---------------------------------------------------------------------------

/**
 * Reads a transferred ArrayBuffer and sums it as a Float64Array.
 * The caller should transfer the buffer (not structured-clone it) so
 * `buffer.byteLength === 0` on the caller side once the call is sent.
 */
export function sumFloat64Buffer(buffer: ArrayBuffer): number {
  const view = new Float64Array(buffer);
  let total = 0;
  for (let i = 0; i < view.length; i++) total += view[i];
  return total;
}

/**
 * Allocates and returns a new ArrayBuffer of `count` doubles.
 * Confirms the return-path transfer works, not just the argument path.
 */
export function createFloat64Buffer(count: number, fillValue = 1): ArrayBuffer {
  const view = new Float64Array(count).fill(fillValue);
  return view.buffer;
}

/**
 * Round-trips a buffer: mutates it in place and returns the SAME
 * underlying buffer, transferred back. Good for verifying that the
 * buffer sent out and the buffer received back are transfer-linked
 * rather than accidentally cloned.
 */
export function doubleInPlace(buffer: ArrayBuffer): ArrayBuffer {
  const view = new Float64Array(buffer);
  for (let i = 0; i < view.length; i++) view[i] *= 2;
  return buffer;
}

/**
 * Accepts an array of transferred buffers and merges them into one.
 * Exercises transfer-list handling for arrays of transferables, not
 * just a single top-level transferable argument.
 */
export function mergeBuffers(buffers: ArrayBuffer[]): ArrayBuffer {
  const totalBytes = buffers.reduce((sum, b) => sum + b.byteLength, 0);
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const buf of buffers) {
    merged.set(new Uint8Array(buf), offset);
    offset += buf.byteLength;
  }
  return merged.buffer;
}

/**
 * A transferable nested inside a plain object. Exercises BFS-style
 * transfer detection (walking enumerable properties to find nested
 * transferables) rather than only checking top-level arguments.
 */
export function describeNestedBuffer(payload: {
  meta: string;
  timestamp: number;
  buffer: ArrayBuffer;
}): { meta: string; timestamp: number; byteLength: number; checksum: number } {
  const view = new Uint8Array(payload.buffer);
  let checksum = 0;
  for (let i = 0; i < view.length; i++) checksum = (checksum + view[i]) % 65536;
  return {
    meta: payload.meta,
    timestamp: payload.timestamp,
    byteLength: payload.buffer.byteLength,
    checksum,
  };
}

/**
 * A transferable nested two levels deep (array of objects, each holding
 * a buffer). Useful for stress-testing recursive transfer-list walking.
 */
export function sumNestedBufferList(
  items: Array<{ label: string; buffer: ArrayBuffer }>,
): Array<{ label: string; sum: number }> {
  return items.map(({ label, buffer }) => {
    const view = new Uint8Array(buffer);
    let sum = 0;
    for (let i = 0; i < view.length; i++) sum += view[i];
    return { label, sum };
  });
}

/**
 * Transfers a MessagePort rather than an ArrayBuffer/TypedArray, in
 * case your transfer-list logic special-cases buffer-like objects and
 * misses other transferable types.
 */
export function pingPort(port: MessagePort): void {
  port.postMessage("pong");
  port.close();
}
