import type { TPartialTuple } from "./partialTuple.js";
import type { TPermutationTuple } from "./permutationTuple.js";

export type TPartialTupleUnordered<T extends readonly any[]> =
    TPartialTuple<T> extends infer S
        ? S extends readonly any[]
            ? TPermutationTuple<S[number]>
            : never
        : never;
