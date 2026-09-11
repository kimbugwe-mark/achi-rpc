import type { MessagePort, Transferable, Worker } from "node:worker_threads";
import { handleError } from "../utilities/handleerror";
import { transferableBFS } from "../utilities/transferable";
import { isMessagePort } from "../utilities/isMessagePort";

const ActiveTasks: Map<number, any> = new Map();
let requestId = 0;

class RPCInstance {
  /**
   * @param context {MessagePort | Worker} used to setup an rpc client that calls functions
   */
  constructor(context: MessagePort | Worker) {
    context.addListener("error", handleError);
    context.addListener("messageerror", handleError);
    context.addListener("exit", handleError);
    context.addListener("message", PromisedTask);
    return new Proxy(context, {
      get(target, property) {
        if (
          property == "then" ||
          property == "catch" ||
          typeof property != "string"
        ) {
          return;
        }
        return (...args: any[]) => {
          if ((target as any)[property] != undefined) {
            return (target as any)[property](...args);
          }
          return new Promise((resolve, reject) => {
            ActiveTasks.set(requestId, { resolve, reject });
            let task: RPCRequest = {
              requestId,
              args,
              property: property as string,
            };
            try {
              target.postMessage(task, transferableBFS(args) as Transferable[]);
              requestId++;
            } catch (error) {
              ActiveTasks.delete(requestId);
              reject(error);
            }
          });
        };
      },
    });
  }
}

class RPCInstanceServer {
  protected customConstructors: Map<string, Function>;
  protected context: Worker | MessagePort;
  /**
   * @param context {Worker | MessagePort} used to setup an rpc endpoint for functions
   */
  constructor(context: Worker | MessagePort) {
    context.addListener("error", handleError);
    context.addListener("messageerror", handleError);
    this.customConstructors = new Map();
    this.context = context;
    this.context.addListener(
      "message",
      this.queueTask.bind(this) as unknown as EventListener,
    );
    if (isMessagePort(this.context)) {
      this.context.start();
    }
  }
  /**
   * Exports functions to the rpc client
   * @param {Array<Function> | Function} constructors
   */
  public export(constructors: Array<Function> | Function) {
    if (Array.isArray(constructors)) {
      let index = constructors.length;
      while (index--) {
        this.customConstructors.set(
          constructors[index].name,
          constructors[index],
        );
      }
    } else {
      this.customConstructors.set(constructors.name, constructors);
    }
  }
  protected postMessage(
    context: Worker | MessagePort,
    CompletedTask: RPCResponse,
  ) {
    try {
      context.postMessage(
        CompletedTask,
        transferableBFS(CompletedTask.value) as Transferable[],
      );
    } catch (error: any) {
      CompletedTask.value = error;
      CompletedTask.isError = true;
      context.postMessage(
        CompletedTask,
        transferableBFS(error) as Transferable[],
      );
    }
  }
  protected async processPromise(
    CompletedTask: RPCResponse,
  ): Promise<RPCResponse> {
    try {
      CompletedTask.value = await CompletedTask.value;
      return CompletedTask;
    } catch (error) {
      CompletedTask.isError = true;
      CompletedTask.value = error;
      if (error instanceof Promise) {
        return this.processPromise(CompletedTask);
      } else {
        return CompletedTask;
      }
    }
  }
  protected processTask(task: RPCRequest): RPCResponse {
    let userConstructor = this.customConstructors.get(task.property);
    if (!userConstructor) {
      let CompletedTask: RPCResponse = {
        requestId: task.requestId,
        isError: true,
        value: new Error(`${task.property} is not present in the rpc server`),
      };
      return CompletedTask;
    }
    try {
      let CompletedTask: RPCResponse = {
        requestId: task.requestId,
        isError: false,
        value: userConstructor(...task.args),
      };
      return CompletedTask;
    } catch (error) {
      let CompletedTask: RPCResponse = {
        requestId: task.requestId,
        isError: true,
        value: error,
      };
      return CompletedTask;
    }
  }
  protected async queueTask(event: RPCRequest) {
    let task: RPCRequest = event;
    if (task.property != undefined) {
      let CompletedTask = this.processTask(task);
      if (CompletedTask.value instanceof Promise) {
        CompletedTask = await this.processPromise(CompletedTask);
      }
      this.postMessage(this.context, CompletedTask);
    }
  }
}
function PromisedTask(event: any) {
  if (event && typeof event === "object" && "watch:import" in event) {
    return; // internal watch-mode bookkeeping, ignore it
  }
  let resolvedTask: RPCRequest & RPCResponse = event;
  if (resolvedTask.isError != undefined) {
    //event.stopImmediatePropagation()
    let pendingPromise = ActiveTasks.get(resolvedTask.requestId);
    ActiveTasks.delete(resolvedTask.requestId);
    if (resolvedTask.isError) {
      pendingPromise.reject(resolvedTask.value);
    } else {
      pendingPromise.resolve(resolvedTask.value);
    }
  }
}

export { RPCInstance, RPCInstanceServer };
