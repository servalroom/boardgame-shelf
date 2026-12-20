import { execFileSync } from "node:child_process";
import config from "../cloudflare.config.ts";

// cf は --local を省くとリモートに適用するため、対象の明示を必須にする。
const target = process.argv[2];
if (target !== "local" && target !== "remote") throw new Error("Specify local or remote");

const args = ["d1", "migrations", "apply", config.worker.env.DB.id];
if (target === "local") args.push("--local", "--persist-to", ".wrangler/state");
execFileSync("cf", args, { stdio: "inherit" });
