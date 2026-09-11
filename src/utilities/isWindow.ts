export function isWindow(target: unknown): target is Window {
  return (
    typeof target === "object" &&
    target !== null &&
    (target as Window).window === target
  );
}