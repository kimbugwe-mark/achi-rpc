import { isMessagePort } from "../utilities/isMessagePort";
import { handleError } from "../utilities/handleerror";
import { transferableBFS } from "../utilities/transferable";
import { isWindow } from "../utilities/isWindow";

const ActiveTasks: Map<number, any> = new Map();
let requestId = 0;

class RPCInstance {
  /**
   * @param context {Worker | DedicatedWorkerGlobalScope | MessagePort | Window} used to setup an rpc client that calls functions
   * @param targetOrigin {string} Required only if context is a Window or iframe
   */
  constructor(
    context: Worker | DedicatedWorkerGlobalScope | MessagePort | Window,
    targetOrigin?: string,
  ) {
    context.addEventListener("error", handleError);
    context.addEventListener("messageerror", handleError);
    if (isWindow(context)) {
      if (targetOrigin == undefined) {
        throw new Error("target origin is required");
      }
      context.addEventListener("message", PromisedTaskWindow as EventListener);
      function PromisedTaskWindow(event: MessageEvent) {
        if (event.origin == targetOrigin || targetOrigin == "*") {
          PromisedTask(event);
        }
      }
      return new Proxy(context, {
        get(target, property) {
          return (...args: any[]) => {
            if (
              property == "then" ||
              property == "catch" ||
              typeof property != "string"
            ) {
              return;
            }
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
                target.postMessage(
                  task,
                  targetOrigin,
                  transferableBFS(task.args) as Transferable[],
                );
                requestId++;
              } catch (error) {
                ActiveTasks.delete(requestId);
                reject(error);
              }
            });
          };
        },
      });
    } else {
      context.addEventListener("message", PromisedTask as EventListener);
      if (isMessagePort(context)) {
        context.start();
      }
      return new Proxy(context, {
        get(
          target: Worker | DedicatedWorkerGlobalScope | MessagePort,
          property,
        ) {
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
                target.postMessage(
                  task,
                  transferableBFS(task.args) as Transferable[],
                );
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
}

class RPCInstanceServer {
  protected customConstructors: Map<string, Function>;
  protected context: Worker | DedicatedWorkerGlobalScope | MessagePort | Window;
  protected targetOrigin?: string;
  /**
   * @param context {Worker | DedicatedWorkerGlobalScope | MessagePort | Window} used to setup an rpc endpoint for functions
   * @param targetOrigin {string} Required only if context is a Window or iframe
   */
  constructor(
    context: Worker | DedicatedWorkerGlobalScope | MessagePort | Window,
    targetOrigin?: string,
  ) {
    context.addEventListener("error", handleError);
    context.addEventListener("messageerror", handleError);
    this.customConstructors = new Map();
    this.context = context;
    if (isWindow(this.context)) {
      if (targetOrigin == undefined) {
        throw new Error("target origin is required");
      }
      this.targetOrigin = targetOrigin;
      this.context.addEventListener(
        "message",
        this.queueTaskWindow.bind(this) as unknown as EventListener,
      );
    } else {
      this.context.addEventListener(
        "message",
        this.queueTask.bind(this) as unknown as EventListener,
      );
      if (isMessagePort(this.context)) {
        this.context.start();
      }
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
    context: Worker | DedicatedWorkerGlobalScope | MessagePort,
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
  protected postMessageWindow(context: Window, CompletedTask: RPCResponse) {
    try {
      context.postMessage(
        CompletedTask,
        this.targetOrigin as string,
        transferableBFS(CompletedTask.value) as Transferable[],
      );
    } catch (error: any) {
      CompletedTask.value = error;
      CompletedTask.isError = true;
      context.postMessage(
        CompletedTask,
        this.targetOrigin as string,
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
  protected async queueTask(event: MessageEvent) {
    let task: RPCRequest = event.data;
    if (task.property != undefined) {
      event.stopImmediatePropagation();
      let CompletedTask = this.processTask(task);
      if (CompletedTask.value instanceof Promise) {
        CompletedTask = await this.processPromise(CompletedTask);
      }
      this.context = this.context as Exclude<typeof this.context, Window>;
      this.postMessage(this.context, CompletedTask);
    }
  }
  protected async queueTaskWindow(event: MessageEvent) {
    if (event.origin == this.targetOrigin || this.targetOrigin == "*") {
      let task: RPCRequest = event.data;
      if (task.property != undefined) {
        event.stopImmediatePropagation();
        let CompletedTask = this.processTask(task);
        if (CompletedTask.value instanceof Promise) {
          CompletedTask = await this.processPromise(CompletedTask);
        }
        this.postMessageWindow(this.context as Window, CompletedTask);
      }
    }
  }
}
function PromisedTask(event: MessageEvent) {
  let resolvedTask: RPCRequest & RPCResponse = event.data;
  if (resolvedTask.isError != undefined) {
    event.stopImmediatePropagation();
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
