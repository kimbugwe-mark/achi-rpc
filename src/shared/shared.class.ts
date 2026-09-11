import { RPCInstance, RPCInstanceServer } from "@RPCInstance";
import type {
  MessagePort as NodeMessagePort,
  Worker as NodeWorker,
} from "worker_threads";
import { handleError } from "../utilities/handleerror";
import { transferableBFS } from "../utilities/transferable";
import { objectRegistry } from "./gc";
import { isWindow } from "../utilities/isWindow";

const ActiveTasks: Map<number, any> = new Map();
let requestId = 0;

class RPC {
  rpc: RPCInstance;
  targetOrigin?: string;
  /**
   * @param context {Worker | DedicatedWorkerGlobalScope | NodeWorker | MessagePort} used to setup an rpc client for both classes and functions
   * @param targetOrigin {string} Required only if context is a Window or iframe
   */
  constructor(
    context: Worker | DedicatedWorkerGlobalScope | NodeWorker | MessagePort,
    targetOrigin?: string,
  ) {
    if (isWindow(context)) {
      if (targetOrigin == undefined) {
        throw new Error("target origin is required");
      }
      this.targetOrigin = targetOrigin;
      this.rpc = new RPCInstance(context as any, targetOrigin);
    } else {
      this.rpc = new RPCInstance(context as any);
    }
  }

  /**
   * returns an rpc client that calls functions
   */
  public getRPC() {
    return this.rpc;
  }

  /**
   * returns a class that is a proxy to the remote class
   *
   * @param {string | Function} customConstructor - the remote class or the name of the remote class
   *
   * @returns {new (...any: any) => ReturnType<any>}
   */
  public getConstructor(
    customConstructor: string | Function,
  ): new (...any: any) => ReturnType<any> {
    let constructor = class {},
      rpc = this.rpc;
    if (typeof customConstructor == "function") {
      customConstructor = customConstructor.name;
    }
    Object.defineProperty(constructor, "name", { value: customConstructor });
    return new Proxy(constructor, {
      async construct(target, args) {
        const { port1, port2 } = new MessageChannel();
        try {
          await (rpc as any).startRPCServer(port2, target.name, args);
        } catch (error) {
          throw error;
        }
        port1.onmessage = PromisedTask;
        port1.onmessageerror = handleError;
        Object.defineProperty(port1, "name", { value: target.name });
        const prox = new Proxy(port1, {
          get(target, property, receiver) {
            if (
              property == "then" ||
              property == "catch" ||
              typeof property != "string"
            ) {
              return;
            }
            if ((target as any)[property]) {
              if (typeof (target as any)[property] == "function") {
                if (property == "close") {
                  target.onmessage = null;
                  target.onmessageerror = null;
                  let task: RPCRequest = {
                    args,
                    property,
                    requestId: 1,
                  };
                  target.postMessage(task);
                  objectRegistry?.unregister(receiver);
                }
                return (...args: any[]) => {
                  (target as any)[property](...args);
                };
              } else {
                return (target as any)[property];
              }
            }
            return (...args: any[]) =>
              new Promise((resolve, reject) => {
                ActiveTasks.set(requestId, { resolve, reject });
                const task: RPCRequest = {
                  requestId,
                  property: property as string,
                  args,
                };
                try {
                  target.postMessage(task, transferableBFS(args));
                  requestId++;
                } catch (error) {
                  ActiveTasks.delete(requestId);
                  reject(error);
                }
              });
          },
        });
        objectRegistry?.register(prox, port1, prox);
        return prox;
      },
    });
  }
}

class RPCServer extends RPCInstanceServer {
  isWindow: boolean = false;
  /**
   * @param context {MessagePort | Worker | DedicatedWorkerGlobalScope | NodeWorker | NodeMessagePort | Window} used to setup an rpc endpoint for both classes and functions
   * @param targetOrigin {string} Required only if context is a Window or iframe
   */
  constructor(
    context:
      | MessagePort
      | Worker
      | DedicatedWorkerGlobalScope
      | NodeWorker
      | NodeMessagePort
      | Window,
    targetOrigin?: string,
  ) {
    if (isWindow(context)) {
      super(context, targetOrigin);
      this.isWindow = true;
    } else {
      super(context as any);
    }
  }
  protected async startRPCServer(
    requestId: number,
    port: MessagePort,
    customConstructor: string,
    args: any[],
  ) {
    const constructor = this.customConstructors.get(
      customConstructor,
    ) as FunctionConstructor;
    const postMessage = this.isWindow
      ? this.postMessageWindow.bind(this)
      : this.postMessage.bind(this);
    if (!constructor) {
      let CompletedTask: RPCResponse = {
        requestId: requestId,
        isError: true,
        value: new Error(
          `${customConstructor} is not present in the rpc server`,
        ),
      };
      postMessage(this.context as any, CompletedTask);
    } else {
      try {
        let instance = new constructor(...args);
        port.onmessageerror = handleError;
        port.onmessage = (event) => {
          if (event.data.property == "close") {
            port.onmessage = null;
            port.onmessageerror = null;
            instance = null as any;
            return;
          }
          this.processPortTask(port, event.data, instance);
        };
        let CompletedTask: RPCResponse = {
          requestId,
          value: undefined,
          isError: false,
        };
        postMessage(this.context as any, CompletedTask);
      } catch (error) {
        let CompletedTask: RPCResponse = {
          requestId,
          value: error,
          isError: true,
        };
        postMessage(this.context as any, CompletedTask);
      }
    }
  }
  protected async processPortTask(
    port: MessagePort,
    task: RPCRequest,
    instance: Object,
  ) {
    let CompletedTask: RPCResponse;
    try {
      CompletedTask = {
        requestId: task.requestId,
        value: (instance as any)[task.property](...task.args),
        isError: false,
      };
    } catch (error) {
      CompletedTask = {
        requestId: task.requestId,
        value: error,
        isError: true,
      };
    }
    if (CompletedTask.value instanceof Promise) {
      CompletedTask = await this.processPromise(CompletedTask);
    }
    this.postMessage(port, CompletedTask);
  }
  protected async queueTask(event: MessageEvent & RPCRequest) {
    if (event?.data?.property != undefined || event?.property != undefined) {
      let task: RPCRequest;
      if (event?.data?.property) {
        task = event.data;
        event.stopImmediatePropagation();
      } else {
        task = event;
      }
      if (task.property == "startRPCServer") {
        this.startRPCServer(
          task.requestId,
          ...(task.args as [
            port: MessagePort,
            customConstructor: string,
            args: any[],
          ]),
        );
      } else {
        super.queueTask(event);
      }
    }
  }
  protected async queueTaskWindow(event: MessageEvent & RPCRequest) {
    if (event?.data?.property != undefined || event?.property != undefined) {
      let task: RPCRequest;
      if (event?.data?.property) {
        task = event.data;
        event.stopImmediatePropagation();
      } else {
        task = event;
      }
      if (task.property == "startRPCServer") {
        if (this.targetOrigin == event.origin || this.targetOrigin == "*") {
          this.startRPCServer(
            task.requestId,
            ...(task.args as [
              port: MessagePort,
              customConstructor: string,
              args: any[],
            ]),
          );
        }
      } else {
        super.queueTaskWindow(event);
      }
    }
  }
}
function PromisedTask(event: MessageEvent) {
  let resolvedTask: RPCRequest & RPCResponse = event.data;
  if (!resolvedTask.isError != undefined) {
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

export { RPC, RPCServer };
