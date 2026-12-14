import { expect, test } from "bun:test";
import { hostCpuSampler } from "../src/machine.ts";

test("host CPU needs two valid samples and never turns a counter reset into usage", () => {
  let times = { idle: 100, user: 50, nice: 0, sys: 0, irq: 0 };
  let now = 0;
  const read = hostCpuSampler(() => [{ times }], () => now);
  expect(read()).toBeNull();
  now += 5000;
  times = { ...times, user: 125, idle: 125 };
  expect(read()).toBe(75);
  times = { ...times, idle: 150 };
  expect(read()).toBe(75);
  now += 5000;
  expect(read()).toBe(0);
  now += 5000;
  times = { ...times, user: 0, idle: 0 };
  expect(read()).toBeNull();
  now += 60000;
  times = { ...times, user: 10, idle: 90 };
  expect(read()).toBeNull();
});
