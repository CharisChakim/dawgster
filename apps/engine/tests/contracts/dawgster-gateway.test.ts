import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareGateway } from "../../../../scripts/build/dawgster-gateway.ts";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");

test("gateway builds apply checked edits only in the scratch copy", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gateway build "));
  const source = join(dir, "backend");
  const changes = join(dir, "changes");
  const path = "src/example.ts";
  const before = "first\nsecond\nthird\n";
  const after = "first\nnew\nthird\nlast\n";
  try {
    for (const folder of [source, changes]) mkdirSync(join(folder, "src"), { recursive: true });
    mkdirSync(join(source, "node_modules"));
    mkdirSync(join(source, "tests"));
    writeFileSync(join(source, "package.json"), "{}");
    writeFileSync(join(source, "tsconfig.json"), "{}");
    writeFileSync(join(source, path), before);
    writeFileSync(join(changes, "manifest.json"), JSON.stringify({
      [path]: [digest(before), digest(after)],
      "tests/new.ts": [null, digest("check\n")],
    }));
    mkdirSync(join(changes, "tests"));
    writeFileSync(join(changes, "tests/new.ts.rcs"), "a0 1\ncheck\n");
    const delta = join(changes, path + ".rcs");
    writeFileSync(delta, "d2 1\na2 1\nnew\na3 1\nlast\n");
    const stage = (name: string) => prepareGateway(source, join(dir, name), changes);
    const copy = await stage("good");
    expect(readFileSync(join(copy, path), "utf8")).toBe(after);
    expect(readFileSync(join(copy, "tests/new.ts"), "utf8")).toBe("check\n");
    expect(readFileSync(join(source, path), "utf8")).toBe(before);
    writeFileSync(delta, "d2 1\n");
    await expect(stage("truncated")).rejects.toThrow("result");
    writeFileSync(join(source, path), "different\n");
    await expect(stage("changed")).rejects.toThrow("source");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
