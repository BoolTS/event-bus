import type { TDeepWritable } from "../types/index.js";

const typedArraySlice = Object.getPrototypeOf(Uint8Array.prototype).slice;

const clone = (obj: any, copies: Map<object, object>): any => {
    if (obj === null || typeof obj !== "object") {
        return obj;
    }

    const existingCopy = copies.get(obj);

    if (existingCopy) {
        return existingCopy;
    }

    if (Array.isArray(obj)) {
        const copy = obj.slice();
        copies.set(obj, copy);

        for (let i = 0; i < copy.length; i++) {
            const value = copy[i];

            if (typeof value === "object" && value !== null) {
                copy[i] = clone(value, copies);
            }
        }

        return copy;
    }

    const prototype = Object.getPrototypeOf(obj);

    if (prototype === Object.prototype) {
        const copy: any = { ...obj };
        copies.set(obj, copy);

        for (const key in copy) {
            const value = copy[key];

            if (typeof value === "object" && value !== null) {
                copy[key] = clone(value, copies);
            }
        }

        return copy;
    }

    let copy: any;

    if (obj instanceof Date) {
        copy = new Date(obj.getTime());
    } else if (obj instanceof RegExp) {
        copy = new RegExp(obj.source, obj.flags);
    } else if (obj instanceof ArrayBuffer) {
        copy = obj.slice(0);
    } else if (obj instanceof DataView) {
        copy = new DataView(
            obj.buffer.slice(obj.byteOffset, obj.byteOffset + obj.byteLength)
        );
    } else if (ArrayBuffer.isView(obj)) {
        // Not `obj.slice()`: Buffer overrides it to share memory
        copy = typedArraySlice.call(obj);
    }

    if (copy) {
        copies.set(obj, copy);

        return copy;
    }

    if (obj instanceof Map) {
        copy = new Map();
        copies.set(obj, copy);

        for (const [key, value] of obj) {
            copy.set(clone(key, copies), clone(value, copies));
        }

        return copy;
    }

    if (obj instanceof Set) {
        copy = new Set();
        copies.set(obj, copy);

        for (const value of obj) {
            copy.add(clone(value, copies));
        }

        return copy;
    }

    copy = Object.create(prototype);
    copies.set(obj, copy);

    for (const key of Object.keys(obj)) {
        copy[key] = clone(obj[key], copies);
    }

    return copy;
};

export const deepWritable = <T>(obj: T): TDeepWritable<T> =>
    clone(obj, new Map());
