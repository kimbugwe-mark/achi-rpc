import { RPCInstanceServer } from "../../dist/node/index.mjs";
import { parentPort } from "node:worker_threads";
import * as workerFunctions from "../test-entities/functions.ts";

if (parentPort != null) {
  const rpc = new RPCInstanceServer(parentPort);
  for (const key of Object.keys(workerFunctions) as Array<
    keyof typeof workerFunctions
  >) {
    const instance = workerFunctions[key];
    rpc.export(instance);
  }
}
