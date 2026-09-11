import { type Asyncify } from "../../dist/node/index.mjs";

export class Square {
  width: number;
  height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  public getWidth(): number {
    return this.width;
  }
  public getHeight() {
    return this.height;
  }
  public async getArea() {
    return this.width * this.height;
  }
}

export class DataChannel {
  label: string;
  constructor(label: string = "default") {
    this.label = label;
  }

  public getLabel(): string {
    return this.label;
  }

  /**
   * Accepts a (presumably transferred) ArrayBuffer and sums its bytes.
   * If achi-rpc actually transfers this buffer rather than structured-
   * cloning it, the caller's original ArrayBuffer will be detached
   * (byteLength === 0) once this resolves.
   */
  public async sumBytes(buffer: ArrayBuffer): Promise<number> {
    const view = new Uint8Array(buffer);
    let total = 0;
    for (let i = 0; i < view.length; i++) {
      total += view[i];
    }
    return total;
  }

  /**
   * Returns a freshly allocated ArrayBuffer of `size` bytes filled with
   * incrementing values [0, 1, 2, ...]. Returned as a transferable so the
   * caller receives it without a structured-clone copy on the way back.
   */
  public async createBuffer(size: number): Promise<ArrayBuffer> {
    const buffer = new ArrayBuffer(size);
    const view = new Uint8Array(buffer);
    for (let i = 0; i < size; i++) {
      view[i] = i % 256;
    }
    return buffer;
  }

  /**
   * Reads a (presumably transferred) ReadableStream to completion and
   * returns the total byte count it produced. A transferred stream is
   * neutered on the caller's side afterwards (getReader() throws).
   */
  public async consumeStream(
    stream: ReadableStream<Uint8Array>,
  ): Promise<number> {
    const reader = stream.getReader();
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        reader.releaseLock();
        break;
      }
      total += value.byteLength;
    }
    return total;
  }

  /**
   * Produces a ReadableStream emitting `chunkCount` chunks of `chunkSize`
   * bytes each, returned as a transferable stream.
   */
  public async produceStream(
    chunkCount: number,
    chunkSize: number,
  ): Promise<ReadableStream<Uint8Array>> {
    let emitted = 0;
    return new ReadableStream<Uint8Array>({
      pull(controller) {
        if (emitted >= chunkCount) {
          controller.close();
          return;
        }
        emitted++;
        controller.enqueue(new Uint8Array(chunkSize).fill(emitted));
      },
    });
  }

  /**
   * Takes a plain object with no Transferable members. This has no
   * transferable path — it always goes over structured clone, so the
   * caller's original object is left untouched. Useful as a contrast
   * against the transfer-based methods above.
   */
  public async describePayload(payload: {
    id: number;
    tags: string[];
  }): Promise<string> {
    return `${payload.id}:${payload.tags.join(",")}`;
  }
}
