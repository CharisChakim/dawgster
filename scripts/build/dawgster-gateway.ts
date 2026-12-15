import { createHash } from "node:crypto";
import { cp, mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");

// GNU diff -n stores only additions and deleted line numbers. Both refer to the original file.
function applyDelta(original: string, delta: string): string {
  const lines = original.split("\n");
  const edits = delta.trimEnd() === "" ? [] : delta.split("\n");
  if (edits.at(-1) === "") edits.pop();
  const out: string[] = [];
  let cursor = 0;
  for (let i = 0; i < edits.length; i++) {
    const match = /^([ad])(\d+) (\d+)$/.exec(edits[i]!);
    if (!match) throw new Error("Malformed gateway delta");
    const adding = match[1] === "a";
    const at = Number(match[2]) - (adding ? 0 : 1);
    const count = Number(match[3]);
    if (at < cursor || at >= lines.length || count < 1 || (adding ? i + count >= edits.length : at + count >= lines.length)) {
      throw new Error("Gateway delta outside file bounds");
    }
    out.push(...lines.slice(cursor, at));
    if (adding) {
      out.push(...edits.slice(i + 1, i + count + 1));
      i += count;
    }
    cursor = at + (adding ? 0 : count);
  }
  return out.concat(lines.slice(cursor)).join("\n");
}

/** Build against a temporary backend. Never edit the submodule or put its state in the build. */
export async function prepareGateway(
  source: string, scratch: string, changes = join(import.meta.dir, "../dawgster/gateway"),
): Promise<string> {
  const manifest: Record<string, [string | null, string]> = JSON.parse(await readFile(join(changes, "manifest.json"), "utf8"));
  const target = join(scratch, "backend");
  await mkdir(target, { recursive: true });
  for (const name of ["package.json", "tsconfig.json", "src", "tests"]) {
    await cp(join(source, name), join(target, name), { recursive: true, errorOnExist: true, force: false });
  }
  for (const [path, [before, after]] of Object.entries(manifest)) {
    if (!/^(src|tests)\/(?:[\w.-]+\/)*[\w.-]+\.ts$/.test(path) || path.includes("..")) throw new Error("Invalid gateway path");
    const file = join(target, path);
    const input = before === null ? "" : await readFile(file, "utf8");
    if (before !== null && digest(input) !== before) throw new Error("Unexpected gateway source: " + path);
    const output = applyDelta(input, await readFile(join(changes, path + ".rcs"), "utf8"));
    if (digest(output) !== after) throw new Error("Unexpected gateway result: " + path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, output, { flag: before === null ? "wx" : "w" });
  }
  await symlink(resolve(source, "node_modules"), join(target, "node_modules"), "junction");
  return target;
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) throw new Error("Supply an empty scratch directory");
  await prepareGateway(join(import.meta.dir, "../../internals/nougate/apps/backend"), resolve(dir));
}
