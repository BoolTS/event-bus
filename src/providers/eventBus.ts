import { deepFreeze } from "../ultils/functions";
import { deepWritable } from "../ultils/functions/deepWritable";
import type { TDeepReadonly, TDeepWritable } from "../ultils/types";

export type TListener<T extends object> = (args: T) => any;
export type TEventReturn<T = any> = T;

/**
 * Parent of singletons
 */
export class EventBus<
    TState extends {},
    TEvents extends { [key: string]: TEventReturn } = {}
> {
    private readonly _listeners = new Map<
        TListener<TDeepReadonly<TState>>,
        TListener<TDeepReadonly<TState>>
    >();

    private readonly _eventListeners: Partial<{
        [key in keyof TEvents]: Map<
            (args: TDeepReadonly<TEvents[key]>) => any,
            undefined
        >;
    }> = Object();

    #readonlyState: TDeepReadonly<TState> = deepFreeze<TState>(Object());
    /** Created on first read of `$writableState`, dropped on every `setState` */
    #writableState: TDeepWritable<TState> | undefined;

    /**
     * Subcribe station by listener(s)
     * @param args
     */
    public subscribe(
        args: Required<{
            listeners:
                | TListener<
                      | TState
                      | TDeepReadonly<TState>
                      | TDeepReadonly<TDeepWritable<TState>>
                  >
                | Array<
                      TListener<
                          | TState
                          | TDeepReadonly<TState>
                          | TDeepReadonly<TDeepWritable<TState>>
                      >
                  >;
        }>
    ) {
        const { listeners } = args;
        const convertedListeners = !Array.isArray(listeners)
            ? [listeners]
            : listeners;

        try {
            for (let i = 0; i < convertedListeners.length; i++) {
                if (this._listeners.has(convertedListeners[i])) {
                    continue;
                }

                this._listeners.set(
                    convertedListeners[i],
                    convertedListeners[i]
                );
            }
        } catch (error) {
            console.error(error);
        }
    }

    /**
     * Unsubcribe station on specific listenter(s)
     * @param args
     */
    public unsubscribe(
        args: Required<{
            listeners:
                | TListener<
                      | TState
                      | TDeepReadonly<TState>
                      | TDeepReadonly<TDeepWritable<TState>>
                  >
                | Array<
                      TListener<
                          | TState
                          | TDeepReadonly<TState>
                          | TDeepReadonly<TDeepWritable<TState>>
                      >
                  >;
        }>
    ) {
        const { listeners } = args;
        const convertedListeners = !Array.isArray(listeners)
            ? [listeners]
            : listeners;

        try {
            for (let i = 0; i < convertedListeners.length; i++) {
                if (!this._listeners.has(convertedListeners[i])) {
                    continue;
                }

                this._listeners.delete(convertedListeners[i]);
            }
        } catch (error) {
            console.error(error);
        }
    }

    /**
     * Subcribe to receive event(s) base on defined event name
     * @param args
     */
    public subscribeOnEvent<TEventName extends keyof TEvents>(
        args: Required<{
            eventName: TEventName;
            listeners: (
                args: TDeepReadonly<TEvents[TEventName]>
            ) =>
                | any
                | Promise<any>
                | Array<
                      (
                          args: TDeepReadonly<TEvents[TEventName]>
                      ) => any | Promise<any>
                  >;
        }>
    ) {
        const { eventName, listeners } = args;
        const convertedListeners = !Array.isArray(listeners)
            ? [listeners]
            : listeners;

        try {
            if (!this._eventListeners[eventName]) {
                this._eventListeners[eventName] = new Map();

                for (let i = 0; i < convertedListeners.length; i++) {
                    this._eventListeners[eventName]?.set(
                        convertedListeners[i],
                        undefined
                    );
                }
            } else {
                for (let i = 0; i < convertedListeners.length; i++) {
                    if (
                        !this._eventListeners[eventName]?.has(
                            convertedListeners[i]
                        )
                    ) {
                        this._eventListeners[eventName]?.set(
                            convertedListeners[i],
                            undefined
                        );
                    }
                }
            }
        } catch (error) {
            console.error(error);
        }
    }

    /**
     * Subcribe on customize event
     * @param args
     */
    public unsubscribeOnEvent<TEventName extends keyof TEvents>(
        args: Required<{
            eventName: TEventName;
            listeners: (
                args: TDeepReadonly<TEvents[TEventName]>
            ) =>
                | any
                | Promise<any>
                | Array<
                      (
                          args: TDeepReadonly<TEvents[TEventName]>
                      ) => any | Promise<any>
                  >;
        }>
    ) {
        const { eventName, listeners } = args;
        const convertedListeners = !Array.isArray(listeners)
            ? [listeners]
            : listeners;

        try {
            if (!this._eventListeners[eventName]) {
                return;
            }

            for (let i = 0; i < convertedListeners.length; i++) {
                if (
                    !this._eventListeners[eventName]?.has(convertedListeners[i])
                ) {
                    continue;
                }

                this._eventListeners[eventName]?.delete(convertedListeners[i]);
            }
        } catch (error) {
            console.error(error);
        }
    }

    /**
     * Update state and emit new state changes to listening React component(s)
     *
     * The updater receives the current readonly state: return a new object and
     * reuse unchanged branches, they are kept without being copied again.
     * @param args
     */
    protected setState(
        args:
            | ((args: TDeepReadonly<TState>) => TState | TDeepReadonly<TState>)
            | TState
            | TDeepReadonly<TState>
    ) {
        const newState = {
            ...(args instanceof Function ? args(this.#readonlyState) : args)
        } as TState;

        this.#readonlyState = deepFreeze<TState>(newState);
        this.#writableState = undefined;

        for (const listener of [...this._listeners.keys()]) {
            // Read the state on each turn, a listener may have updated it
            this.#callListener(listener, this.#readonlyState);
        }
    }

    /**
     * Emit an event, all listeners share one deeply readonly version of the data
     * @param args
     */
    protected dispatch<TEventName extends keyof TEvents>(
        args: Required<{
            eventName: TEventName;
            data: TEvents[TEventName] | TDeepReadonly<TEvents[TEventName]>;
        }>
    ) {
        const { eventName, data } = args;
        const listeners = this._eventListeners[eventName];

        if (!listeners || listeners.size < 1) {
            return;
        }

        const readonlyData = deepFreeze(data) as TDeepReadonly<
            TEvents[TEventName]
        >;

        for (const listener of [...listeners.keys()]) {
            this.#callListener(listener, readonlyData);
        }
    }

    /**
     * Call a listener without letting its failure affect the other ones
     */
    #callListener<T>(listener: (args: T) => any, data: T) {
        try {
            const result = listener(data);

            if (
                typeof result === "object" &&
                result !== null &&
                typeof result.then === "function"
            ) {
                Promise.resolve(result).catch(() => {});
            }
        } catch (error) {
            console.error(error);
        }
    }

    get $state() {
        return this.#readonlyState;
    }

    get $writableState(): TDeepWritable<TState> {
        return (this.#writableState ??= deepWritable(
            this.#readonlyState
        ) as TDeepWritable<TState>);
    }
}
