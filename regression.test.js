import v8 from "node:v8";
import test from "ava";
import memcheck, { assertNoLeaks } from "./index.js";

async function withHeapSizes(sizes, callback, onSnapshot = () => undefined) {
  const original = v8.getHeapStatistics;
  let index = 0;
  v8.getHeapStatistics = () => {
    onSnapshot();
    const usedHeapSize = sizes[index];
    index += 1;
    return { total_heap_size: 1000, used_heap_size: usedHeapSize };
  };
  try {
    return await callback();
  } finally {
    v8.getHeapStatistics = original;
  }
}

test.serial("detects growth in a single measured interval", async (t) => {
  await withHeapSizes([100, 200], async () => {
    const result = await memcheck(() => undefined, {
      gcBetweenIterations: false,
      iterations: 1,
    });
    t.is(result.growth, 1);
    t.true(result.leaked);
  });
});

test.serial("warmup calls precede the initial measured snapshot", async (t) => {
  let completed = 0;
  const completedAtSnapshot = [];
  await withHeapSizes(
    [100, 110, 120],
    async () => {
      const result = await memcheck(
        async () => {
          const previous = completed;
          await Promise.resolve();
          t.is(completed, previous);
          completed += 1;
        },
        { gcBetweenIterations: false, iterations: 2 }
      );
      t.is(completed, 5);
      t.deepEqual(
        result.snapshots.map((snapshot) => snapshot.iteration),
        [0, 1, 2]
      );
    },
    () => completedAtSnapshot.push(completed)
  );
  t.deepEqual(completedAtSnapshot, [3, 4, 5]);
});

test.serial(
  "optional garbage collection precedes each measured snapshot",
  async (t) => {
    const originalGc = Object.getOwnPropertyDescriptor(globalThis, "gc");
    const events = [];
    Object.defineProperty(globalThis, "gc", {
      configurable: true,
      value: () => events.push("gc"),
      writable: true,
    });
    try {
      await withHeapSizes(
        [100, 100, 100],
        () => memcheck(() => events.push("scenario"), { iterations: 2 }),
        () => events.push("snapshot")
      );
      t.deepEqual(events, [
        "scenario",
        "scenario",
        "scenario",
        "gc",
        "snapshot",
        "scenario",
        "gc",
        "snapshot",
        "scenario",
        "gc",
        "snapshot",
      ]);

      events.length = 0;
      await withHeapSizes(
        [100, 100],
        () =>
          memcheck(() => events.push("scenario"), {
            gcBetweenIterations: false,
            iterations: 1,
          }),
        () => events.push("snapshot")
      );
      t.deepEqual(events, [
        "scenario",
        "scenario",
        "scenario",
        "snapshot",
        "scenario",
        "snapshot",
      ]);

      Reflect.deleteProperty(globalThis, "gc");
      const result = await withHeapSizes([100, 100], () =>
        memcheck(() => undefined, { iterations: 1 })
      );
      t.is(result.snapshots.length, 2);
      t.false(result.leaked);
    } finally {
      if (originalGc) {
        Object.defineProperty(globalThis, "gc", originalGc);
      } else {
        Reflect.deleteProperty(globalThis, "gc");
      }
    }
  }
);

test.serial(
  "memcheck stops immediately when a warmup scenario throws",
  async (t) => {
    const failure = new Error("warmup failed");
    let calls = 0;
    let snapshots = 0;
    await withHeapSizes(
      [100],
      async () => {
        const error = await t.throwsAsync(
          memcheck(
            () => {
              calls += 1;
              throw failure;
            },
            { gcBetweenIterations: false, iterations: 3 }
          )
        );
        t.is(error, failure);
      },
      () => {
        snapshots += 1;
      }
    );
    t.is(calls, 1);
    t.is(snapshots, 0);
  }
);

test.serial(
  "assertNoLeaks preserves an asynchronous scenario failure after warmup",
  async (t) => {
    const failure = new Error("measured scenario failed");
    let calls = 0;
    let snapshots = 0;
    await withHeapSizes(
      [100, 110],
      async () => {
        const error = await t.throwsAsync(
          assertNoLeaks(
            async () => {
              calls += 1;
              await Promise.resolve();
              if (calls === 5) {
                throw failure;
              }
            },
            { gcBetweenIterations: false, iterations: 3 }
          )
        );
        t.is(error, failure);
      },
      () => {
        snapshots += 1;
      }
    );
    t.is(calls, 5);
    t.is(snapshots, 2);
  }
);

test.serial("detects a growing majority of measured intervals", async (t) => {
  await withHeapSizes([100, 160, 150, 200], async () => {
    await t.throwsAsync(
      assertNoLeaks(() => undefined, {
        gcBetweenIterations: false,
        iterations: 3,
      }),
      {
        message: "Memory leak detected: heap grew by 100.00% over 3 iterations",
      }
    );
  });
});

test.serial(
  "does not treat an evenly split trend as consistent growth",
  async (t) => {
    await withHeapSizes([100, 200, 150], async () => {
      const result = await memcheck(() => undefined, {
        gcBetweenIterations: false,
        iterations: 2,
      });
      t.false(result.leaked);
    });
  }
);

test.serial(
  "growth at the allowed threshold is clean, but above it leaks",
  async (t) => {
    const options = {
      allowedGrowth: 0.25,
      gcBetweenIterations: false,
      iterations: 2,
    };
    await withHeapSizes([100, 110, 125], async () => {
      const result = await assertNoLeaks(() => undefined, options);
      t.is(result.growth, 0.25);
      t.false(result.leaked);
    });

    await withHeapSizes([100, 110, 126], async () => {
      const result = await memcheck(() => undefined, options);
      t.is(result.growth, 0.26);
      t.true(result.leaked);
    });
  }
);

test("rejects invalid iteration counts before running a scenario", async (t) => {
  await Promise.all(
    [
      -1,
      0,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
      "2",
    ].map(async (iterations) => {
      let calls = 0;
      await t.throwsAsync(
        memcheck(
          () => {
            calls += 1;
            throw new Error("scenario must not run");
          },
          { iterations }
        ),
        { instanceOf: TypeError }
      );
      t.is(calls, 0);
    })
  );
});

test("rejects invalid growth thresholds before running a scenario", async (t) => {
  await Promise.all(
    [
      -0.1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      "0.1",
    ].map(async (allowedGrowth) => {
      let calls = 0;
      await t.throwsAsync(
        assertNoLeaks(
          () => {
            calls += 1;
            throw new Error("scenario must not run");
          },
          { allowedGrowth }
        ),
        { instanceOf: TypeError }
      );
      t.is(calls, 0);
    })
  );
});
