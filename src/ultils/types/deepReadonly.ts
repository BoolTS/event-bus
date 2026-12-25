export type TDeepReadonly<T> = T extends (...args: any[]) => any
    ? T
    : T extends readonly any[]
      ? { readonly [K in keyof T]: TDeepReadonly<T[K]> }
      : T extends ReadonlyMap<infer K, infer V>
        ? ReadonlyMap<TDeepReadonly<K>, TDeepReadonly<V>>
        : T extends ReadonlySet<infer V>
          ? ReadonlySet<TDeepReadonly<V>>
          : T extends object
            ? { readonly [K in keyof T]: TDeepReadonly<T[K]> }
            : T;
