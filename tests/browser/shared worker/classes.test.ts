import { afterAll, describe, expect, it, test } from "vitest";
import { RPC, type Asyncify } from "../../../dist/browser/index.mjs";
import { Square, DataChannel } from "../../test-entities/classes.ts";

const sharedWorker = new SharedWorker(
  new URL("./classes.worker.ts", import.meta.url),
  { type: "module" },
);

const rpc = new RPC(sharedWorker.port);

describe("tests Square class", async () => {
  type WorkerSquareType = Asyncify<typeof Square>;
  const WorkerSquare = rpc.getConstructor("Square") as WorkerSquareType;
  const sq1 = await new WorkerSquare(34, 232);
  const sq2 = new Square(34, 232);
  test("test width", async (_) => {
    expect(await sq1.getWidth()).toBe(sq2.getWidth());
  });
});

describe("tests DataChannel transferable objects", async () => {
  type WorkerDataChannelType = Asyncify<typeof DataChannel>;
  const WorkerDataChannel = rpc.getConstructor(
    "DataChannel",
  ) as WorkerDataChannelType;

  test("transfers an ArrayBuffer argument to the worker", async (_) => {
    const dc = await new WorkerDataChannel("buffers");
    const size = 8;
    const buffer = new ArrayBuffer(size);
    const view = new Uint8Array(buffer);
    for (let i = 0; i < size; i++) view[i] = i + 1; // 1..8

    const sum = await dc.sumBytes(buffer);
    expect(sum).toBe(36); // 1+2+...+8

    // A genuinely *transferred* ArrayBuffer is detached on the
    // sending side once postMessage hands it off. If this fails,
    // achi-rpc is structured-cloning the buffer instead of
    // transferring it.
    expect(buffer.byteLength).toBe(0);
  });

  test("receives a transferable ArrayBuffer back from the worker", async (_) => {
    const dc = await new WorkerDataChannel("buffers");
    const returned = await dc.createBuffer(4);
    expect(Array.from(new Uint8Array(returned))).toEqual([0, 1, 2, 3]);
  });

  test("transfers a ReadableStream argument to the worker", async (_) => {
    const dc = await new WorkerDataChannel("streams");
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        controller.enqueue(new Uint8Array([4, 5]));
        controller.close();
      },
    });

    const total = await dc.consumeStream(stream);
    expect(total).toBe(5);
  });

  test("receives a transferable ReadableStream back from the worker", async (_) => {
    const dc = await new WorkerDataChannel("streams");
    const stream = await dc.produceStream(3, 2);
    const reader = stream.getReader();

    let total = 0;
    let chunkCount = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      chunkCount++;
    }
    expect(chunkCount).toBe(3);
    expect(total).toBe(6);
  });

  test("clones a plain payload instead of transferring it", async (_) => {
    const dc = await new WorkerDataChannel("clone");
    const payload = { id: 7, tags: ["a", "b"] };

    const description = await dc.describePayload(payload);
    expect(description).toBe("7:a,b");

    // No Transferable members here, so this always goes over
    // structured clone — the caller's object is untouched.
    expect(payload).toEqual({ id: 7, tags: ["a", "b"] });
  });

  test("two instances keep independent state", async (_) => {
    const a = await new WorkerDataChannel("alpha");
    const b = await new WorkerDataChannel("beta");
    expect(await a.getLabel()).toBe("alpha");
    expect(await b.getLabel()).toBe("beta");
  });
});
