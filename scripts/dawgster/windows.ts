import { buildWindowsDesktop } from "../build/core.ts";
import { PUBLIC_EDITIONS } from "../build/editions.ts";

await buildWindowsDesktop(PUBLIC_EDITIONS[0]!);
