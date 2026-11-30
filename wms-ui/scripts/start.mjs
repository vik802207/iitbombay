import { spawn } from "node:child_process";
import path from "node:path";

const host = process.env.HOST || "127.0.0.1";
const port = process.env.PORT || "5173";
const viteBin = path.resolve("node_modules", "vite", "bin", "vite.js");

const child = spawn(
  process.execPath,
  [viteBin, "--host", host, "--port", port, "--strictPort"],
  {
    stdio: "inherit",
    env: process.env,
  }
);

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
