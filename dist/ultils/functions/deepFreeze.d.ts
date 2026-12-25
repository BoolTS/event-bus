import type { TDeepReadonly } from "../types/index.js";
/**
 * Return a deeply frozen version of the input.
 * Plain objects, arrays, Map, Set and Date are copied, so the input is left untouched,
 * except for branches already returned by this function, which are reused.
 */
export declare function deepFreeze<const T>(obj: T): TDeepReadonly<T>;
