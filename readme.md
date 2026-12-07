<div align="center">
  <img
    src="docs/assets/logo.svg"
    alt="memcheck-node — Automated memory leak regression testing for Node.js"
    width="720"
  >
</div>

<p align="center">
  <strong>Automated memory leak regression testing for Node.js</strong>
</p>

<p align="center">
  <a href="https://github.com/mstuart/memcheck-node/actions/workflows/main.yml"
    ><img
      src="https://github.com/mstuart/memcheck-node/actions/workflows/main.yml/badge.svg"
      alt="CI"
    ></a
  >
  <a href="LICENSE"
    ><img
      src="https://img.shields.io/badge/license-MIT-blue.svg"
      alt="License: MIT"
    ></a
  >
  <a href="https://www.npmjs.com/package/memcheck-node"
    ><img
      src="https://img.shields.io/npm/v/memcheck-node?label=npm"
      alt="npm"
    ></a
  >
  <img
    src="https://img.shields.io/badge/node-%E2%89%A522-339933.svg"
    alt="Node 22+"
  >
  <a href="https://deepwiki.com/mstuart/memcheck-node"
    ><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a
  >
  <a href="https://socket.dev/npm/package/memcheck-node"
    ><img
      src="https://socket.dev/api/badge/npm/package/memcheck-node"
      alt="Socket"
    ></a
  >
</p>

---

## Install

```sh
npm install memcheck-node
```

## Usage

```js
import memcheck, { assertNoLeaks, formatReport } from "memcheck-node";

// Check a scenario for memory leaks
const result = await memcheck(
  async () => {
    // Your scenario: e.g., handle an HTTP request
    const data = processRequest({ id: 1 });
    return data;
  },
  {
    iterations: 5,
    allowedGrowth: 0.1, // Allow up to 10% heap growth
  }
);

console.log(result.leaked);
// => false

console.log(formatReport(result));

// Or use assertNoLeaks in your tests
await assertNoLeaks(async () => {
  // This will throw if a leak is detected
  processRequest({ id: 1 });
});
```

## API

### `memcheck(scenario, options?)`

Returns: `Promise<{leaked, snapshots, growth}>`

Run a scenario function multiple times and detect memory leaks by monitoring heap growth.

#### scenario

Type: `() => unknown`

A synchronous or asynchronous function that performs the operation to test. The checker awaits each invocation and ignores its return value, so value-returning functions can be passed directly.

If a scenario throws or rejects during warmup or measurement, the check stops
and rejects with the original error. This also applies to `assertNoLeaks`.

#### options

##### iterations

Type: `number`\
Default: `5`

Number of snapshot cycles to run. Must be a positive safe integer. Invalid values are rejected before the scenario runs.

The checker first awaits three unmeasured warmup invocations, then takes the initial snapshot (iteration 0). It awaits one scenario invocation for each measured iteration, so the scenario runs `iterations + 3` times in total.

##### gcBetweenIterations

Type: `boolean`\
Default: `true`

When enabled, invoke garbage collection after warmup and after each measured
scenario, immediately before taking its snapshot. Collection is skipped when
`global.gc` is unavailable (for example, when Node was started without
`--expose-gc`). Setting this option to `false` disables these explicit calls.

##### allowedGrowth

Type: `number`\
Default: `0.1`

Maximum allowed heap growth as a finite non-negative decimal (0.1 = 10%). Invalid values are rejected before the scenario runs.

A leak is reported only when growth exceeds this threshold (equality is
allowed) and used heap increases in more than half of the measured intervals.

#### Return value

- `leaked` — `true` if a memory leak was detected
- `snapshots` — Array of `{usedHeapSize, totalHeapSize, iteration}` objects
- `growth` — Percentage growth as a decimal

### `formatReport(result)`

Returns: `string`

Format a memcheck result as a human-readable report. Readonly or frozen snapshot arrays are accepted without modification.

### `assertNoLeaks(scenario, options?)`

Returns: `Promise<MemcheckResult>`

Run memcheck and throw an error if a memory leak is detected. Useful in test suites.

## Related

- [v8](https://nodejs.org/api/v8.html) — Node.js V8 engine API

## License

MIT
