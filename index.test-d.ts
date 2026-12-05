import { expectError, expectType } from "tsd";
import type { MemcheckResult, Snapshot } from "./index.js";
import memcheck, { assertNoLeaks, formatReport } from "./index.js";

// Memcheck returns Promise<MemcheckResult>
const result = await memcheck(async () => {
  /* Scenario */
});
expectType<MemcheckResult>(result);
expectType<boolean>(result.leaked);
expectType<Snapshot[]>(result.snapshots);
expectType<number>(result.growth);

// Snapshot shape
const [snapshot] = result.snapshots;
expectType<number>(snapshot.usedHeapSize);
expectType<number>(snapshot.totalHeapSize);
expectType<number>(snapshot.iteration);

// Memcheck with options
expectType<Promise<MemcheckResult>>(
  memcheck(
    async () => {
      /* Scenario */
    },
    {
      allowedGrowth: 0.2,
      gcBetweenIterations: false,
      iterations: 10,
    }
  )
);

// Memcheck with a sync scenario
expectType<Promise<MemcheckResult>>(
  memcheck(() => {
    /* Scenario */
  })
);

// Value-returning sync and async scenarios are accepted.
expectType<Promise<MemcheckResult>>(memcheck(() => 42));
expectType<Promise<MemcheckResult>>(memcheck(async () => ({ id: 1 })));
expectType<Promise<MemcheckResult>>(assertNoLeaks(() => 42));
expectType<Promise<MemcheckResult>>(assertNoLeaks(async () => ({ id: 1 })));

// FormatReport returns a string
expectType<string>(formatReport(result));
const readonlyResult = {
  growth: 0.25,
  leaked: true,
  snapshots: [
    { iteration: 0, totalHeapSize: 2_000_000, usedHeapSize: 1_000_000 },
  ],
} as const;
expectType<string>(formatReport(readonlyResult));

// AssertNoLeaks returns Promise<MemcheckResult>
expectType<Promise<MemcheckResult>>(
  assertNoLeaks(async () => {
    /* Scenario */
  })
);
expectType<Promise<MemcheckResult>>(
  assertNoLeaks(
    async () => {
      /* Scenario */
    },
    { iterations: 3 }
  )
);

// Requires a scenario argument
expectError(memcheck());
expectError(assertNoLeaks());
