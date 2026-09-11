const objectRegistry: undefined | FinalizationRegistry<MessagePort> =
  typeof FinalizationRegistry == "function"
    ? new FinalizationRegistry(garbageCollector)
    : undefined;
//clean up values for garbage collection
function garbageCollector(port: MessagePort) {
  port.onmessage = null;
  port.onmessageerror = null;
  let task: RPCRequest = {
    args: [],
    property: "close",
    requestId: 1,
  };
  port.postMessage(task);
  port.close();
}
export { objectRegistry };
