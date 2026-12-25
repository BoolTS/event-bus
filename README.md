# @bool-ts/event-bus

A small, typed state store and event bus for TypeScript. Extend one class to get:

- **State**: update it from inside the class, read it anywhere, subscribe to changes.
- **Events**: dispatch named events with typed data.
- **Protection**: listeners receive deeply readonly data. A listener can not change what the next one receives.
- **Speed**: unchanged branches of the state are reused, so a small update costs the same whatever the size of the state.

No runtime dependencies.

## Contents

- [Install](#install)
- [Quick start](#quick-start)
- [State](#state)
- [Events](#events)
- [Listeners](#listeners)
- [What is readonly](#what-is-readonly)
- [Use with React](#use-with-react)
- [API](#api)
- [Benchmark](#benchmark)
- [Migrate from 1.x](#migrate-from-1x)
- [Development](#development)

## Install

```bash
bun add @bool-ts/event-bus
```

The package ships both an ES module (`import`) and a CommonJS build (`require`), with types.

## Quick start

`setState` and `dispatch` are `protected`: only your class can change the state or emit events. Everything else goes through the methods you expose.

```ts
import { EventBus } from "@bool-ts/event-bus";

type TCartItem = { id: number; name: string; quantity: number };

type TCartState = {
    items: TCartItem[];
    coupon: string | null;
};

type TCartEvents = {
    checkedOut: { orderId: string; total: number };
};

class CartStore extends EventBus<TCartState, TCartEvents> {
    constructor() {
        super();

        this.setState({ items: [], coupon: null });
    }

    addItem(item: TCartItem) {
        this.setState((state) => ({ ...state, items: [...state.items, item] }));
    }

    setCoupon(coupon: string | null) {
        this.setState((state) => ({ ...state, coupon }));
    }

    checkOut(orderId: string, total: number) {
        this.dispatch({ eventName: "checkedOut", data: { orderId, total } });
    }
}

const cart = new CartStore();

cart.subscribe({
    listeners: (state) => console.log("Items:", state.items.length)
});

cart.subscribeOnEvent({
    eventName: "checkedOut",
    listeners: ({ orderId, total }) => console.log(orderId, total)
});

cart.addItem({ id: 1, name: "Coffee", quantity: 2 });
cart.checkOut("order-1", 9.5);
```

The state is an empty object until the first `setState`, so set the initial state in the constructor.

## State

### Update

`setState` **replaces** the state, it does not merge. Spread the previous state to keep the other fields.

```ts
import { EventBus } from "@bool-ts/event-bus";

type TState = { count: number; user: { name: string; tags: string[] } };

class Store extends EventBus<TState> {
    constructor() {
        super();
        this.setState({ count: 0, user: { name: "Neo", tags: [] } });
    }

    // With an updater
    increase() {
        this.setState((state) => ({ ...state, count: state.count + 1 }));
    }

    // With a value
    reset() {
        this.setState({ ...this.$state, count: 0 });
    }

    // Nested: copy only the path that changes
    addTag(tag: string) {
        this.setState((state) => ({
            ...state,
            user: { ...state.user, tags: [...state.user.tags, tag] }
        }));
    }
}
```

The updater receives the readonly state. Changing it in place throws a `TypeError`: always return a new object.

Every `setState` creates a new `$state` and calls all listeners, even if no value changed. Nested branches you did not touch keep the same reference, so they can be compared with `===`.

### Read

| Property         | Returns                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `$state`         | The current state, deeply readonly.                                                          |
| `$writableState` | A deep, mutable copy of the state. Changing it does not change `$state` or notify listeners. |

`$writableState` is created on first read, then shared by everyone who reads it until the next `setState`. It copies the whole state, so prefer `$state` unless you need to mutate a draft.

## Events

Event names and data types come from the second type parameter. The data is made readonly once, then shared by all the listeners of the event. Without a listener, `dispatch` does nothing.

Events are not stored: a listener only receives the events dispatched after it subscribed.

## Listeners

- They are called synchronously, in the order they subscribed.
- The same function is only registered once per state or event.
- If a listener throws, the error is logged with `console.error` and the next listeners still run.
- Async listeners are not awaited, and **their rejections are ignored silently**. Handle errors inside the listener.
- State listeners are not called on subscription, only on the next `setState`.

Keep a reference to the function to unsubscribe:

```ts
import { EventBus } from "@bool-ts/event-bus";

class Clock extends EventBus<{ now: number }, { tick: number }> {
    tick(now: number) {
        this.setState({ now });
        this.dispatch({ eventName: "tick", data: now });
    }
}

const clock = new Clock();
const onState = (state: { readonly now: number }) => console.log(state.now);
const onTick = (now: number) => console.log(now);

clock.subscribe({ listeners: [onState] });
clock.subscribeOnEvent({ eventName: "tick", listeners: onTick });

clock.tick(1);

clock.unsubscribe({ listeners: [onState] });
clock.unsubscribeOnEvent({ eventName: "tick", listeners: onTick });
```

## What is readonly

This applies to `$state`, to the state given to listeners and to event data.

| Value                     | Protected | How                                                                              |
| ------------------------- | --------- | -------------------------------------------------------------------------------- |
| Plain objects, arrays     | Yes       | Copied, then frozen. Your original object is left untouched.                     |
| `Map`, `Set`, `Date`      | Yes       | Copied. Methods such as `set`, `add`, `delete` or `setTime` throw a `TypeError`. |
| `Map` keys, `Set` members | Yes       | Objects are **frozen in place**, so that `get` and `has` still find them.        |
| Other class instances     | Partly    | **Frozen in place**, deeply. Private fields (`#field`) can still change.         |
| Typed arrays, `Buffer`    | No        | JavaScript can not freeze them. They are shared as is.                           |
| Functions                 | No        | Shared as is.                                                                    |

Things to know:

- **Do not put live objects in the state or in event data**: sockets, requests, services, class instances with their own behavior. Freezing them in place can break them. Pass an id or plain data instead.
- Since plain data is copied, `store.$state.user === user` is `false` when `user` is the object you passed in.
- The types follow: arrays become `readonly`, `Map` becomes `ReadonlyMap`, `Set` becomes `ReadonlySet`. `Date` setters are only blocked at runtime.
- `$writableState` can not copy class instances that use private fields.

## Use with React

`$state` keeps the same reference between two updates, which is what `useSyncExternalStore` needs.

```tsx
import { useSyncExternalStore } from "react";

import { cart } from "./cart";

const subscribe = (listener: () => void) => {
    cart.subscribe({ listeners: listener });

    return () => cart.unsubscribe({ listeners: listener });
};

export const useCart = () => useSyncExternalStore(subscribe, () => cart.$state);
```

## API

### `class EventBus<TState, TEvents = {}>`

| Type parameter | Description                                  |
| -------------- | -------------------------------------------- |
| `TState`       | The shape of the state, an object.           |
| `TEvents`      | A map of event names to the type of the data |

| Member                                         | Access    | Description                                                            |
| ---------------------------------------------- | --------- | ---------------------------------------------------------------------- |
| `$state`                                       | public    | The current readonly state.                                            |
| `$writableState`                               | public    | A mutable deep copy of the state.                                      |
| `subscribe({ listeners })`                     | public    | Listen to state changes. Takes a function or an array of functions.    |
| `unsubscribe({ listeners })`                   | public    | Stop listening. Takes a function or an array of functions.             |
| `subscribeOnEvent({ eventName, listeners })`   | public    | Listen to an event. Takes a function or an array of functions.         |
| `unsubscribeOnEvent({ eventName, listeners })` | public    | Stop listening to an event. Takes a function or an array of functions. |
| `setState(state \| updater)`                   | protected | Replace the state, then call the state listeners.                      |
| `dispatch({ eventName, data })`                | protected | Call the listeners of an event.                                        |

### Types

| Type           | Description                                |
| -------------- | ------------------------------------------ |
| `TListener<T>` | `(args: T) => any`                         |
| `TEventReturn` | The constraint for the values of `TEvents` |

## Benchmark

```bash
bun run benchmark
```

To compare with another version, pass the path of its entry file: `bun run benchmark ../other/src/index.ts`.

Measured on an Apple M2 Pro with Bun 1.5.0. Median time per call in microseconds, lower is better. The state holds an array of N small nested objects.

### `setState`

| Update                               | Version | N = 10 | N = 1,000 | N = 10,000 |
| ------------------------------------ | ------- | -----: | --------: | ---------: |
| Updater, one top-level field         | 1.0.2   |   2.43 |    219.73 |   2,666.40 |
|                                      | 2.0.0   |   0.19 |      0.17 |       0.18 |
| `{ ...$state }`, one top-level field | 1.0.2   |   1.38 |    112.40 |   1,092.26 |
|                                      | 2.0.0   |   0.20 |      0.20 |       0.17 |
| Updater, one item of the array       | 1.0.2   |   2.49 |    218.23 |   2,738.36 |
|                                      | 2.0.0   |   0.94 |     50.51 |     559.99 |
| `{ ...$writableState }`              | 1.0.2   |   2.43 |    217.06 |   2,630.52 |
|                                      | 2.0.0   |   4.50 |    358.29 |   4,051.50 |
| Entirely new state                   | 1.0.2   |   1.40 |    115.56 |   1,127.79 |
|                                      | 2.0.0   |   3.32 |    279.91 |   3,065.28 |

The last two rows are slower than in 1.0.2: new data is now copied before it is frozen, to leave your objects untouched.

### `dispatch`

| Data        | Version | 1 listener | 10 listeners | 100 listeners |
| ----------- | ------- | ---------: | -----------: | ------------: |
| `{ id: 1 }` | 1.0.2   |       0.09 |         0.41 |          2.69 |
|             | 2.0.0   |       0.30 |         0.42 |          1.09 |

| Data, with one listener   | Version | N = 10 | N = 1,000 | N = 10,000 |
| ------------------------- | ------- | -----: | --------: | ---------: |
| New array of N objects    | 1.0.2   |   0.07 |      0.07 |       0.07 |
|                           | 2.0.0   |   2.12 |    264.52 |   2,623.06 |
| Array taken from `$state` | 1.0.2   |   0.07 |      0.07 |       0.06 |
|                           | 2.0.0   |   0.05 |      0.05 |       0.06 |

Version 1.0.2 passed event data as is, without any protection. In 2.0.0, new data is copied and frozen once per `dispatch`.

### Keep it fast

- Use an updater or spread `$state`, not `$writableState`.
- Copy only the path that changes, and reuse the rest.
- For large event data, dispatch a part of `$state`, or an id that listeners look up.

## Migrate from 1.x

Version 2 makes the data given to listeners readonly everywhere.

- **Updaters receive a readonly state.** Replace `state.count++; return state;` with `return { ...state, count: state.count + 1 };`.
- **Event data is readonly.** Listeners that changed `data` now throw, and their parameter type is readonly. Copy the data first.
- **`Map`, `Set` and `Date` in the state are readonly.** Create a new one to update it.
- **Data is copied.** The state and event data no longer share references with the plain objects you pass in.
- **Class instances in event data are frozen in place.** Check your `dispatch` calls for live objects.
- **A listener that throws no longer stops the next ones.**
- **Only the package root can be imported.** `dist/index.js` is replaced by `dist/index.mjs` and `dist/index.cjs`, and deep imports such as `@bool-ts/event-bus/dist/...` no longer resolve.

## Development

```bash
bun install
bun run fmt        # Format the .ts files and sort their imports
bun run benchmark  # Measure setState and dispatch
bun run build      # Type check, then build to ./dist
```

## License

[MIT](./LICENSE)
