export function isMessagePort(target: unknown): target is MessagePort {
  return (
    typeof target === "object" &&
    target !== null &&
    typeof (target as MessagePort).postMessage === "function" &&
    typeof (target as MessagePort).start === "function" &&
    typeof (target as MessagePort).close === "function"
  );
}