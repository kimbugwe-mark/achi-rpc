/// <reference lib="webworker" />
import { RPCServer } from "../../../dist/browser/index.mjs";
import * as workerFunctions from "../../test-entities/classes.ts";

declare const self: DedicatedWorkerGlobalScope;
const rpc = new RPCServer(self);
for (const key of Object.keys(workerFunctions) as Array<
  keyof typeof workerFunctions
>) {
  const instance = workerFunctions[key];
  rpc.export(instance);
}
