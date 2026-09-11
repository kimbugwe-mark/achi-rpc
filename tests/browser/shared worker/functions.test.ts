import { afterAll, describe, expect, it, test } from "vitest";
import { RPCInstance, type Asyncify } from "../../../dist/browser/index.mjs";

import * as mainThread from "../../test-entities/functions.ts";

type workerTypes = Asyncify<typeof import("../../test-entities/functions.ts")>;

const sharedWorker = new SharedWorker(
  new URL("./functions.worker.ts", import.meta.url),
  { type: "module" },
);
const rpc = new RPCInstance(sharedWorker.port) as workerTypes & Worker;
describe("basic call patterns: rpc vs mainThread", () => {
  it("adds", async () => {
    expect(await rpc.add(2, 3)).toBe(mainThread.add(2, 3));
  });

  it("asyncDelay", async () => {
    expect(await rpc.asyncDelay(5, "done")).toBe(
      await mainThread.asyncDelay(0, "done"),
    );
  });

  it("throwsError", async () => {
    await expect(rpc.throwsError("boom")).rejects.toThrow("boom");
    expect(() => mainThread.throwsError("boom")).toThrow("boom");
  });

  it("asyncThrowsError", async () => {
    await expect(rpc.asyncThrowsError("async boom")).rejects.toThrow(
      "async boom",
    );
    await expect(mainThread.asyncThrowsError("async boom")).rejects.toThrow(
      "async boom",
    );
  });

  it("fibonacci", async () => {
    expect(await rpc.fibonacci(20)).toBe(mainThread.fibonacci(20));
  });

  it("processRecord", async () => {
    const input = { id: 1, tags: ["a", "b"] };
    expect(await rpc.processRecord(input)).toEqual(
      mainThread.processRecord(input),
    );
  });

  it("formatSummary", async () => {
    expect(await rpc.formatSummary("widgets", 3, true)).toBe(
      mainThread.formatSummary("widgets", 3, true),
    );
  });

  it("ping", async () => {
    expect(await rpc.ping()).toBe(mainThread.ping());
  });
});

describe("transferable objects: rpc vs mainThread", () => {
  it("sumFloat64Buffer", async () => {
    // Separate buffer instances with identical content: the rpc call
    // transfers (detaches) its buffer, so the mainThread call needs its
    // own copy rather than reusing the same ArrayBuffer.
    const rpcBuffer = new Float64Array([1, 2, 3, 4]).buffer;
    const mainBuffer = new Float64Array([1, 2, 3, 4]).buffer;

    const rpcResult = await rpc.sumFloat64Buffer(rpcBuffer);
    expect(rpcBuffer.byteLength).toBe(0); // confirms it was transferred, not cloned

    expect(rpcResult).toBe(mainThread.sumFloat64Buffer(mainBuffer));
  });

  it("createFloat64Buffer", async () => {
    const rpcResult = await rpc.createFloat64Buffer(4, 2);
    const mainResult = mainThread.createFloat64Buffer(4, 2);
    expect(Array.from(new Float64Array(rpcResult))).toEqual(
      Array.from(new Float64Array(mainResult)),
    );
  });

  it("doubleInPlace", async () => {
    const rpcBuffer = new Float64Array([1, 2, 3]).buffer;
    const mainBuffer = new Float64Array([1, 2, 3]).buffer;

    const rpcResult = await rpc.doubleInPlace(rpcBuffer);
    const mainResult = mainThread.doubleInPlace(mainBuffer);

    expect(rpcBuffer.byteLength).toBe(0); // detached after transfer out
    expect(Array.from(new Float64Array(rpcResult))).toEqual(
      Array.from(new Float64Array(mainResult)),
    );
  });

  it("mergeBuffers", async () => {
    const rpcBuffers = [
      new Uint8Array([1, 2, 3]).buffer,
      new Uint8Array([4, 5]).buffer,
    ];
    const mainBuffers = [
      new Uint8Array([1, 2, 3]).buffer,
      new Uint8Array([4, 5]).buffer,
    ];

    const rpcResult = await rpc.mergeBuffers(rpcBuffers);
    const mainResult = mainThread.mergeBuffers(mainBuffers);

    expect(rpcBuffers.every((b) => b.byteLength === 0)).toBe(true);
    expect(Array.from(new Uint8Array(rpcResult))).toEqual(
      Array.from(new Uint8Array(mainResult)),
    );
  });

  it("describeNestedBuffer", async () => {
    const rpcPayload = {
      meta: "sample",
      timestamp: 123,
      buffer: new Uint8Array([10, 20, 30]).buffer,
    };
    const mainPayload = {
      meta: "sample",
      timestamp: 123,
      buffer: new Uint8Array([10, 20, 30]).buffer,
    };

    const rpcResult = await rpc.describeNestedBuffer(rpcPayload);
    expect(rpcPayload.buffer.byteLength).toBe(0); // nested transferable was detected

    expect(rpcResult).toEqual(mainThread.describeNestedBuffer(mainPayload));
  });

  it("sumNestedBufferList", async () => {
    const rpcItems = [
      { label: "a", buffer: new Uint8Array([1, 1, 1]).buffer },
      { label: "b", buffer: new Uint8Array([2, 2]).buffer },
    ];
    const mainItems = [
      { label: "a", buffer: new Uint8Array([1, 1, 1]).buffer },
      { label: "b", buffer: new Uint8Array([2, 2]).buffer },
    ];

    const rpcResult = await rpc.sumNestedBufferList(rpcItems);
    expect(rpcItems.every((item) => item.buffer.byteLength === 0)).toBe(true);

    expect(rpcResult).toEqual(mainThread.sumNestedBufferList(mainItems));
  });

  it("pingPort", async () => {
    const rpcChannel = new MessageChannel();
    const mainChannel = new MessageChannel();

    const rpcReceived = new Promise<string>((resolve) => {
      rpcChannel.port1.onmessage = (event) => resolve(event.data as string);
    });
    const mainReceived = new Promise<string>((resolve) => {
      mainChannel.port1.onmessage = (event) => resolve(event.data as string);
    });

    await rpc.pingPort(rpcChannel.port2);
    await mainThread.pingPort(mainChannel.port2);

    expect(await rpcReceived).toBe(await mainReceived);
  });
});
