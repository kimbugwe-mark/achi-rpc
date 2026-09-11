import { RPCServer } from "../../dist/node/index.mjs";
import { parentPort } from "node:worker_threads";
import * as workerFunctions from "../test-entities/classes.ts";

if (parentPort != null) {
  const rpc = new RPCServer(parentPort);
  for (const key of Object.keys(workerFunctions) as Array<
    keyof typeof workerFunctions
  >) {
    const instance = workerFunctions[key];
    rpc.export(instance);
  }
}
