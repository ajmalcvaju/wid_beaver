import { spawn } from "node:child_process";
import path from "node:path";

const env = { ...process.env };
const existing = (env.NODE_OPTIONS || "").trim();
if (!existing.includes("--use-system-ca")) {
  env.NODE_OPTIONS = [existing, "--use-system-ca"].filter(Boolean).join(" ");
}

const nextBin = path.resolve("node_modules/next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env,
});

child.on("exit", (code) => process.exit(code ?? 0));
