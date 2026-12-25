import type { TDeepReadonly } from "../types/index.js";

/**
 * Objects known to be frozen all the way down by this module.
 * `Object.isFrozen` is not enough: it says nothing about nested levels.
 */
const deepFrozenObjects = new WeakSet<object>();

/**
 * `Object.freeze` does not protect the content of Map, Set and Date.
 * Build a constructor whose instances are still `instanceof` the base class,
 * but whose mutating methods throw. The prototype is shared: no cost per instance.
 */
const createReadonlyClass = (
    base: { prototype: object; name: string },
    isMutator: (name: string) => boolean
): Function => {
    const readonlyClass = function () {};
    const prototype = Object.create(base.prototype);

    for (const name of Object.getOwnPropertyNames(base.prototype)) {
        if (isMutator(name)) {
            Object.defineProperty(prototype, name, {
                value: () => {
                    throw new TypeError(
                        `Can not call "${name}" on a readonly ${base.name}`
                    );
                }
            });
        }
    }

    readonlyClass.prototype = Object.freeze(prototype);

    return readonlyClass;
};

const ReadonlyMapClass = createReadonlyClass(Map, (name) =>
    ["set", "delete", "clear", "getOrInsert", "getOrInsertComputed"].includes(
        name
    )
);
const ReadonlySetClass = createReadonlyClass(Set, (name) =>
    ["add", "delete", "clear"].includes(name)
);
const ReadonlyDateClass = createReadonlyClass(Date, (name) =>
    name.startsWith("set")
);

/**
 * Freeze class instances in place, because they can not be copied safely.
 */
const freezeInPlace = (obj: object): void => {
    // Typed arrays can not be frozen, `Object.freeze` throws on them
    if (deepFrozenObjects.has(obj) || ArrayBuffer.isView(obj)) {
        return;
    }

    deepFrozenObjects.add(obj);
    Object.freeze(obj);

    for (const key of Object.keys(obj)) {
        const value = (obj as any)[key];

        if (typeof value === "object" && value !== null) {
            freezeInPlace(value);
        }
    }
};

/**
 * Map keys and Set members are looked up by identity, so they are frozen in place instead of copied.
 */
const toReadonlyBuiltIn = (
    obj: Map<unknown, unknown> | Set<unknown> | Date,
    copies: Map<object, object>
): object => {
    let copy: object;

    if (obj instanceof Date) {
        copy = Reflect.construct(Date, [obj.getTime()], ReadonlyDateClass);
        copies.set(obj, copy);
    } else if (obj instanceof Map) {
        copy = Reflect.construct(Map, [], ReadonlyMapClass);
        copies.set(obj, copy);

        for (const [key, value] of obj) {
            if (typeof key === "object" && key !== null) {
                freezeInPlace(key);
            }

            Map.prototype.set.call(
                copy,
                key,
                typeof value === "object" && value !== null
                    ? toFrozen(value, copies)
                    : value
            );
        }
    } else {
        copy = Reflect.construct(Set, [], ReadonlySetClass);
        copies.set(obj, copy);

        for (const value of obj) {
            if (typeof value === "object" && value !== null) {
                freezeInPlace(value);
            }

            Set.prototype.add.call(copy, value);
        }
    }

    deepFrozenObjects.add(copy);

    return Object.freeze(copy);
};

const toFrozen = (obj: object, copies: Map<object, object>): object => {
    // Unchanged branches of the previous state are reused as is
    if (deepFrozenObjects.has(obj)) {
        return obj;
    }

    const existingCopy = copies.get(obj);

    if (existingCopy) {
        return existingCopy;
    }

    let copy: any;

    if (Array.isArray(obj)) {
        copy = obj.slice();
        copies.set(obj, copy);

        for (let i = 0; i < copy.length; i++) {
            const value = copy[i];

            if (typeof value === "object" && value !== null) {
                copy[i] = toFrozen(value, copies);
            }
        }
    } else {
        const prototype = Object.getPrototypeOf(obj);

        if (
            prototype === Map.prototype ||
            prototype === Set.prototype ||
            prototype === Date.prototype
        ) {
            return toReadonlyBuiltIn(obj as any, copies);
        }

        if (prototype !== Object.prototype && prototype !== null) {
            freezeInPlace(obj);

            return obj;
        }

        copy =
            prototype === null
                ? Object.assign(Object.create(null), obj)
                : { ...obj };
        copies.set(obj, copy);

        for (const key in copy) {
            const value = copy[key];

            if (typeof value === "object" && value !== null) {
                copy[key] = toFrozen(value, copies);
            }
        }
    }

    deepFrozenObjects.add(copy);

    return Object.freeze(copy);
};

/**
 * Return a deeply frozen version of the input.
 * Plain objects, arrays, Map, Set and Date are copied, so the input is left untouched,
 * except for branches already returned by this function, which are reused.
 */
export function deepFreeze<const T>(obj: T): TDeepReadonly<T> {
    if (typeof obj !== "object" || obj === null) {
        return obj as TDeepReadonly<T>;
    }

    return toFrozen(obj, new Map()) as TDeepReadonly<T>;
}
