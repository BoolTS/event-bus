/**
 * Usage:
 *   bun run benchmark
 *   bun run benchmark <path to another src/index.ts>   (compare with another version)
 */
import { resolve } from "node:path";

import type { EventBus as TEventBus } from "../src";

type TItem = { id: number; name: string; meta: { a: number; b: boolean } };
type TState = {
    count: number;
    user: { name: string; tags: string[] };
    items: TItem[];
};
type TEvents = { ping: { id: number }; list: TItem[] };

const ITEM_COUNTS = [10, 1_000, 10_000];
const LISTENER_COUNTS = [1, 10, 100];
const ROUNDS = 15;
const WARMUP_ROUNDS = 5;
const ROUND_MS = 30;

const target = process.argv[2]
    ? resolve(process.argv[2])
    : resolve(import.meta.dir, "../src/index.ts");
const { EventBus } = (await import(target)) as { EventBus: typeof TEventBus };

class BenchmarkBus extends EventBus<TState, TEvents> {
    public set(...args: Parameters<EventBusSetState>) {
        this.setState(...args);
    }

    public emitPing(data: TEvents["ping"]) {
        this.dispatch({ eventName: "ping", data });
    }

    public emitList(data: TEvents["list"]) {
        this.dispatch({ eventName: "list", data });
    }
}

type EventBusSetState = BenchmarkBus["setState"];

const createItems = (count: number): TItem[] =>
    Array.from({ length: count }, (_, index) => ({
        id: index,
        name: `name-${index}`,
        meta: { a: index, b: true }
    }));

const createState = (count: number): TState => ({
    count: 0,
    user: { name: "neo", tags: ["x", "y"] },
    items: createItems(count)
});

/** Let pending microtasks and timers run, so promises do not pile up */
const drain = () => new Promise<void>((done) => setTimeout(done, 0));

/** Median time of one call, in microseconds */
const measure = async (run: () => void): Promise<number> => {
    const samples: number[] = [];

    // Find how many calls fill one round
    let calls = 1;

    while (true) {
        const start = performance.now();

        for (let i = 0; i < calls; i++) {
            run();
        }

        const elapsed = performance.now() - start;
        await drain();

        if (elapsed >= ROUND_MS / 2 || calls >= 50_000) {
            break;
        }

        calls *= 2;
    }

    for (let round = 0; round < WARMUP_ROUNDS + ROUNDS; round++) {
        const start = performance.now();

        for (let i = 0; i < calls; i++) {
            run();
        }

        const elapsed = performance.now() - start;
        await drain();

        if (round >= WARMUP_ROUNDS) {
            samples.push((elapsed * 1_000) / calls);
        }
    }

    return samples.sort((a, b) => a - b)[samples.length >> 1]!;
};

const printTable = async (
    title: string,
    columns: string[],
    rows: Array<[name: string, runs: Array<() => void>]>
) => {
    console.log(`\n### ${title}\n`);
    console.log(`| Time per call (µs) | ${columns.join(" | ")} |`);
    console.log(`| --- | ${columns.map(() => "---:").join(" | ")} |`);

    for (const [name, runs] of rows) {
        const cells: string[] = [];

        for (const run of runs) {
            cells.push((await measure(run)).toFixed(2));
        }

        console.log(`| ${name} | ${cells.join(" | ")} |`);
    }
};

const forEachItemCount = (
    create: (bus: BenchmarkBus, count: number) => () => void
) =>
    ITEM_COUNTS.map((count) => {
        const bus = new BenchmarkBus();
        bus.set(createState(count));

        return create(bus, count);
    });

console.log(`Target: ${target}`);
console.log(`Bun ${Bun.version}, ${process.platform} ${process.arch}`);

await printTable(
    "setState",
    ITEM_COUNTS.map((count) => `${count} items`),
    [
        [
            "Updater, one top-level field",
            forEachItemCount(
                (bus) => () =>
                    bus.set((state) => ({ ...state, count: state.count + 1 }))
            )
        ],
        [
            "Spread `$state`, one top-level field",
            forEachItemCount(
                (bus) => () => bus.set({ ...bus.$state, count: 1 })
            )
        ],
        [
            "Updater, one item of the array",
            forEachItemCount(
                (bus) => () =>
                    bus.set((state) => ({
                        ...state,
                        items: state.items.map((item) =>
                            item.id === 3 ? { ...item, name: "new" } : item
                        )
                    }))
            )
        ],
        [
            "Spread `$writableState`, one top-level field",
            forEachItemCount(
                (bus) => () => bus.set({ ...bus.$writableState, count: 1 })
            )
        ],
        [
            "Entirely new state",
            forEachItemCount((bus, count) => {
                const state = createState(count);

                return () => bus.set(state);
            })
        ]
    ]
);

await printTable(
    "dispatch, small data",
    LISTENER_COUNTS.map((count) => `${count} listener(s)`),
    [
        [
            "`{ id: 1 }`",
            LISTENER_COUNTS.map((count) => {
                const bus = new BenchmarkBus();

                for (let i = 0; i < count; i++) {
                    bus.subscribeOnEvent({
                        eventName: "ping",
                        listeners: (data) => data.id + i
                    });
                }

                return () => bus.emitPing({ id: 1 });
            })
        ]
    ]
);

await printTable(
    "dispatch, one listener",
    ITEM_COUNTS.map((count) => `${count} items`),
    [
        [
            "New data",
            forEachItemCount((bus, count) => {
                const items = createItems(count);
                bus.subscribeOnEvent({
                    eventName: "list",
                    listeners: (data) => data.length
                });

                return () => bus.emitList(items);
            })
        ],
        [
            "Data taken from `$state`",
            forEachItemCount((bus) => {
                bus.subscribeOnEvent({
                    eventName: "list",
                    listeners: (data) => data.length
                });

                return () => bus.emitList(bus.$state.items as TItem[]);
            })
        ]
    ]
);
