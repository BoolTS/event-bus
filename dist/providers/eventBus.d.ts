import type { TDeepReadonly, TDeepWritable } from "../ultils/types";
export type TListener<T extends object> = (args: T) => any;
export type TEventReturn<T = any> = T;
/**
 * Parent of singletons
 */
export declare class EventBus<TState extends {}, TEvents extends {
    [key: string]: TEventReturn;
} = {}> {
    #private;
    private readonly _listeners;
    private readonly _eventListeners;
    /**
     * Subcribe station by listener(s)
     * @param args
     */
    subscribe(args: Required<{
        listeners: TListener<TState | TDeepReadonly<TState> | TDeepReadonly<TDeepWritable<TState>>> | Array<TListener<TState | TDeepReadonly<TState> | TDeepReadonly<TDeepWritable<TState>>>>;
    }>): void;
    /**
     * Unsubcribe station on specific listenter(s)
     * @param args
     */
    unsubscribe(args: Required<{
        listeners: TListener<TState | TDeepReadonly<TState> | TDeepReadonly<TDeepWritable<TState>>> | Array<TListener<TState | TDeepReadonly<TState> | TDeepReadonly<TDeepWritable<TState>>>>;
    }>): void;
    /**
     * Subcribe to receive event(s) base on defined event name
     * @param args
     */
    subscribeOnEvent<TEventName extends keyof TEvents>(args: Required<{
        eventName: TEventName;
        listeners: (args: TDeepReadonly<TEvents[TEventName]>) => any | Promise<any> | Array<(args: TDeepReadonly<TEvents[TEventName]>) => any | Promise<any>>;
    }>): void;
    /**
     * Subcribe on customize event
     * @param args
     */
    unsubscribeOnEvent<TEventName extends keyof TEvents>(args: Required<{
        eventName: TEventName;
        listeners: (args: TDeepReadonly<TEvents[TEventName]>) => any | Promise<any> | Array<(args: TDeepReadonly<TEvents[TEventName]>) => any | Promise<any>>;
    }>): void;
    /**
     * Update state and emit new state changes to listening React component(s)
     *
     * The updater receives the current readonly state: return a new object and
     * reuse unchanged branches, they are kept without being copied again.
     * @param args
     */
    protected setState(args: ((args: TDeepReadonly<TState>) => TState | TDeepReadonly<TState>) | TState | TDeepReadonly<TState>): void;
    /**
     * Emit an event, all listeners share one deeply readonly version of the data
     * @param args
     */
    protected dispatch<TEventName extends keyof TEvents>(args: Required<{
        eventName: TEventName;
        data: TEvents[TEventName] | TDeepReadonly<TEvents[TEventName]>;
    }>): void;
    get $state(): TDeepReadonly<TState>;
    get $writableState(): TDeepWritable<TState>;
}
