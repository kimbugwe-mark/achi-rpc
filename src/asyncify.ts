type Asyncify<T> = T extends new (...any: infer Args) => infer Return
  ? new (...any: Args) => Promise<{
      [K in keyof InstanceType<T>]: InstanceType<T>[K] extends (
        ...any: infer Args
      ) => infer Return
        ? (...any: Args) => Promise<Awaited<Return>>
        : InstanceType<T>[K];
    }>
  : T extends (...any: infer Args) => infer Return
    ? (...any: Args) => Promise<Awaited<Return>>
    : T extends Object
      ? {
          [K in keyof T]: T[K] extends (...any: infer Args) => infer Return
            ? (...any: Args) => Promise<Awaited<Return>>
            : T[K];
        }
      : never;

export type { Asyncify };
