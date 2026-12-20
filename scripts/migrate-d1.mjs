import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import cfPackage from "cf/package.json" with { type: "json" };
import config from "../cloudflare.config.ts";

// cf は --local を省くとリモートに適用するため、対象の明示を必須にする。
const target = process.argv[2];
if (target !== "local" && target !== "remote") throw new Error("Specify local or remote");

const args = ["d1", "migrations", "apply", config.worker.env.DB.id];
if (target === "local") args.push("--local", "--persist-to", ".wrangler/state");
// Windows の cf.cmd を経由せず、インストール済みの CLI を Node.js で起動する。
const cli = fileURLToPath(new URL(cfPackage.bin.cf, import.meta.resolve("cf/package.json")));
execFileSync(process.execPath, [cli, ...args], { stdio: "inherit" });
