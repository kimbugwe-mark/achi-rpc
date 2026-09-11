# Achi RPC

An RPC library for TypeScript and JavaScript that turns Web Workers, Shared Workers, iframes, and `postMessage`-based threads into plain `async` function calls — no manual message-passing boilerplate required.

It supports the browser as well as other runtimes like Node.js, Bun, Deno, and Cloudflare Workers.

![Chrome 80+](https://img.shields.io/badge/Chrome-80+-green.svg?style=flat-square)
![Edge 80+](https://img.shields.io/badge/Edge-80+-green.svg?style=flat-square)
![Firefox 74+](https://img.shields.io/badge/Firefox-74+-green.svg?style=flat-square)
![Opera 67+](https://img.shields.io/badge/Opera-67+-green.svg?style=flat-square)
![Safari 13.1+](https://img.shields.io/badge/Safari-13.1+-green.svg?style=flat-square)
![Samsung Internet 13.0+](https://img.shields.io/badge/Samsung_Internet-13.0+-green.svg?style=flat-square)
![Node.js 15+](https://img.shields.io/badge/Node.js-22+-green.svg?style=flat-square)
![Deno 1.12+](https://img.shields.io/badge/Deno-1.12+-green.svg?style=flat-square)
![Bun 1.0+](https://img.shields.io/badge/Bun-1.0+-green.svg?style=flat-square)

## Table of contents

- [Why Achi RPC?](#why-achi-rpc)
- [Features](#features)
- [Install](#install)
- [Runtime support](#runtime-support)
- [Functions](#functions)
- [Classes](#classes)
- [Shared worker](#shared-worker)
- [Iframes](#iframes)
- [Usage](#usage)
- [API](#api)
- [How it works](#how-it-works)
- [License](#license)

## Why Achi RPC?

Moving work off the main thread keeps your UI responsive and lets CPU-heavy tasks (parsing, image processing, big computations) run in parallel instead of blocking the page. The problem is that talking to a worker normally means:

- Manually calling `postMessage` and listening for `onmessage`
- Inventing your own way to match a response back to the request that triggered it
- Re-declaring types for whatever you exported, since the worker and the main thread don't share scope
- Writing this all over again for every worker, shared worker, or iframe you add

Achi RPC removes that boilerplate. You export your functions or classes on one side, and call them like normal local functions — `async` — on the other. Autocomplete and types carry over automatically in TypeScript.

**Before** — calling a function directly:

```ts
import { sum, fibonacci } from "./fun";

console.log(fibonacci(56));
console.log(sum(3, 4, 5, 7, 8, 2, 1));
```

**After** — the exact same functions, now running in a worker:

```ts
import { RPCInstance, type Asyncify } from "achi-rpc";

type fun = Asyncify<typeof import("./fun")>;
const rpc = new RPCInstance(
  new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
) as fun & Worker;

console.log(await rpc.fibonacci(56));
console.log(await rpc.sum(3, 4, 5, 7, 8, 2, 1));
```

That's the whole migration: swap the import for `RPCInstance`, wrap it around a `Worker`, and `await` the calls you already had. Everything else — argument passing, return values, error propagation — behaves the way it already did.

## Features

- 🧵 First-class support for Web Workers, Shared Workers, and iframes
- 🪶 Minimal API — most of your existing code stays untouched; you mostly just add `await`
- 🔒 Explicit `targetOrigin` support for secure cross-origin iframe messaging
- 📦 Ships for `npm`/bundlers and as an IIFE build you can load straight from jsDelivr or unpkg — no build step required
- 🌐 Works in the browser, Node.js, Deno, Bun, and Cloudflare Workers
- 🎯 Full TypeScript inference for exported functions and classes via `Asyncify`
- 🚚 Transferable objects (e.g. streams) are detected and transferred automatically
- 🪝 Class instances are wrapped in a proxy — native methods (e.g. `.close()`, `.terminate()`) stay accessible alongside the ones you exported

## Install

```bash
npm install achi-rpc
```

### CDN / IIFE (no bundler required)

Achi RPC also ships an IIFE build, so you can drop it straight into a `<script>` tag via jsDelivr or unpkg:

```html
<!-- jsDelivr -->
<script src="https://cdn.jsdelivr.net/npm/achi-rpc"></script>

<!-- unpkg -->
<script src="https://unpkg.com/achi-rpc"></script>

<script>
  // global name depends on how your build is configured — check dist/ if this differs
  const rpc = new AchiRPC.RPCInstance(new Worker("./worker.js"));
  rpc.fibonacci(56).then(console.log);
</script>
```

Pin a version in production, e.g. `https://cdn.jsdelivr.net/npm/achi-rpc@1`, instead of tracking `latest`.

## Runtime support

| Runtime               | How to use it                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| Browser (main thread) | `RPC` / `RPCInstance` as shown above                                                           |
| Web Worker            | `RPCServer` / `RPCInstanceServer` inside the worker, using `self`                              |
| Shared Worker         | Same as a Worker, but pass the connected `MessagePort` instead of `Worker`/`self`              |
| iframe                | Pass `window` and a `targetOrigin` — see [Iframes](#iframes)                                   |
| Node.js               | Use `worker_threads` and `parentPort` in place of `Worker` and `self`                          |
| Deno                  | Same API as the browser — `new Worker(url, { type: "module" })`                                |
| Bun                   | Same API as the browser — `new Worker(url)`                                                    |
| Cloudflare Workers    | Works over any `postMessage`-compatible transport (e.g. a Durable Object WebSocket connection) |

## Functions

### Main thread

The main thread can also be a worker.
`RPCInstance` only exposes exported functions.

#### Typescript

```ts
import { RPCInstance, type Asyncify } from "achi-rpc";

try {
  //get types of imported functions
  type fun = Asyncify<typeof import("./fun")>;
  // as fun applies imported types to rpc for autocompletion and removes Typescript errors
  const rpc = new RPCInstance(
    new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
  ) as fun & Worker;
  console.log(await rpc.fibonacci(56));
  console.log(await rpc.sum(3, 4, 5, 7, 8, 2, 1));
  //transferable objects like streams are transferred by default
  console.log(await rpc.readStream(readable));
  //worker properties can still be accessed
  rpc.terminate();
} catch (e) {
  console.log(e);
}
```

#### Javascript

```ts
import { RPCInstance } from "achi-rpc";

try {
  const rpc = new RPCInstance(
    new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
  );
  console.log(await rpc.fibonacci(56));
  console.log(await rpc.sum(3, 4, 5, 7, 8, 2, 1));
  rpc.terminate();
} catch (e) {
  console.log(e);
}
```

### Worker thread

#### Typescript and Javascript

```ts
//worker
import { RPCInstanceServer } from "achi-rpc";
import { fibonacci, sum, readStream } from "./fun";

const server = new RPCInstanceServer(self);
//exposes functions to the main thread
server.export([fibonacci, sum, readStream]);
```

## Classes

### Main thread

The main thread can also act as a worker thread to enable duplex communication. RPC exposes only exported class constructors through `getConstructor`, and functions are exposed through the `RPCInstance` interface returned by `getRPC`.

```ts
import { RPC, type Asyncify } from "achi-rpc";

try {
  //get class type of exported class
  type RectangleType = Asyncify<(typeof import("./classes"))["Rectangle"]>;
  //get types of exported functions
  type fun = Asyncify<typeof import("./fun")>;
  const rpc = new RPC(
    new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
  );
  const Rectangle = rpc.getConstructor("Rectangle") as RectangleType &
    MessagePort;
  const rect = await new Rectangle(5, 58);
  console.log(await rect.getHeight());
  console.log(await rect.getWidth());
  console.log(await rect.getArea());
  // closes the message port for the class and removes the class instance,
  // it can also be called automatically if your runtime supports the FinalizationRegistry api
  rect.close();
  //returns an rpc instance for functions
  const rpc1 = rpc.getRPC() as fun & Worker;
  console.log(await rpc1.fibonacci(56));
  console.log(await rpc1.sum(3, 4, 5, 7, 8, 2, 1));
  //terminates the worker
  rpc1.terminate();
} catch (error) {
  console.log(error);
}
```

#### Javascript

```js
import { RPC } from "achi-rpc";
import { Rectangle } from "./rectangle";
try {
  const rpc = new RPC(
    new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
  );
  type WorkerRectangleType = Asyncify<typeof Rectangle>;
  const Rectangle = rpc.getConstructor(Rectangle) as WorkerRectangleType;
//or
  //const Rectangle = rpc.getConstructor("Rectangle");
  const rect = await new Rectangle(5, 58);
  console.log(await rect.getHeight());
  console.log(await rect.getWidth());
  console.log(await rect.getArea());
  // closes the message port for the class and removes the class instance,
  //it can also be called automatically if your runtime supports the FinalizationRegistry api
  rect.close();
  //returns an rpc instance for functions
  const rpc1 = rpc.getRPC();
  console.log(await rpc1.fibonacci(56));
  console.log(await rpc1.sum(3, 4, 5, 7, 8, 2, 1));
  //terminates the worker
  rpc1.terminate();
} catch (error) {
  console.log(error);
}
```

### Child thread

The child thread can also spawn other threads/workers.

#### Typescript and Javascript

```ts
//worker
import { RPCServer } from "achi-rpc";
import { Rectangle } from "./classes";
import { fibonacci, readStream, sum } from "./fun";

const server = new RPCServer(self);
server.export([Rectangle, sum, readStream, fibonacci]);
```

## Shared worker

```ts
//rpc client
const rpc = new RPC(sharedWorker.port);
//worker thread
declare const self: SharedWorkerGlobalScope;
self.addEventListener("connect", (event) => {
  const port = event.ports[0];
  const rpc = new RPCServer(port);
  server.export([Rectangle, sum, readStream, fibonacci]);
});
```

## Iframes

Unlike a `Worker`, a `window` has no dedicated message channel of its own, and cross-origin `postMessage` calls require a `targetOrigin` so the browser only delivers the message to the origin you intend. Achi RPC exposes this as an extra, optional argument on every constructor.

**Parent page (embeds the iframe):**

```ts
import { RPC, RPCInstance } from "achi-rpc";

// helper: resolve once the iframe has finished loading
function getIframe(url: string): Promise<Window> {
  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.src = url;
    iframe.onload = () => resolve(iframe.contentWindow!);
    document.body.appendChild(iframe);
  });
}

// classes and functions — pass the iframe's window and the child's origin
const rpc = new RPC(await getIframe(url), "*");

// functions only
const rpcInstance = new RPCInstance(await getIframe(url), "*");
```

**Iframe (child) page:**

```ts
import { RPCServer, RPCInstanceServer } from "achi-rpc";

// classes and functions — pass window and the parent's origin
const server = new RPCServer(window, "*");
server.export([Rectangle, sum, fibonacci]);

// functions only
const instanceServer = new RPCInstanceServer(window, "*");
instanceServer.export([sum, fibonacci]);
```

> **Security note:** `"*"` above matches any origin and is fine for local development, but it also means any page can send or read these messages. In production, replace it with the exact origin you expect on each side (e.g. `"https://app.example.com"`) rather than the wildcard.

## Usage

Achi RPC can be used for both functions and classes using two different classes: `RPCInstance` and `RPC`.

- **Node.js** — use `worker_threads` and `parentPort` instead of `Worker` and `self` respectively.
- **Deno** and **Bun** — the standard `Worker`/`self` API works the same as in the browser; no changes needed.
- **Cloudflare Workers** — works over any transport that exposes a `postMessage`/`onmessage`-compatible interface, such as a Durable Object's WebSocket connection.
- **Shared workers** — use `SharedWorker.port` and `self.onconnect` → `event.ports[0]` instead of `Worker` and `self`.
- **iframes** — use `window` on both ends, and always pass a `targetOrigin` (see [Iframes](#iframes)).

Transferable objects are transferred by default, so you can pass them without explicitly listing them. Only use objects that support structured cloning or transferring, since every call passes through `postMessage`.

## API

### `Asyncify`

A TypeScript-only utility type that converts the types of exported functions and classes to their `async` equivalents, since every RPC call resolves asynchronously.

### `export`

A method on `RPCServer`/`RPCInstanceServer` instances that exposes the given functions and/or classes to the calling side — the main thread, a parent window, or another worker.

### `RPC`

A class used to create RPC instances that work for both classes and functions. Pairs with `RPCServer` on the other side.

### `RPCInstance`

A class used to create RPC instances for functions only; it has no methods of its own. Pairs with `RPCInstanceServer` on the other side.

### `RPCServer`

Runs on the callee side (a worker, iframe, or child thread) and exposes both classes and functions to whatever created it with `RPC`.

### `RPCInstanceServer`

Runs on the callee side and exposes functions only to whatever created it with `RPCInstance`.

### `getRPC`

A method of the `RPC` class used to get an RPC instance for functions.

### `getConstructor`

A method of the `RPC` class used to get RPC constructors for exported classes.

## How it works

- Transferable objects are detected and handled automatically.
- Function calls are sent over `postMessage`.
- Classes are backed by the Channel Messaging API, so each instance gets its own `MessagePort`.
- Every client is wrapped in a Proxy, so native methods (e.g. `.terminate()` on a `Worker`, `.close()` on a `MessagePort`) stay accessible. Avoid naming your own exported members the same as these native ones, since class instances always communicate through their `MessagePort`.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
