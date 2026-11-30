// Runs a package manager command behind a spinner and shows the tail of its output if it fails.

import { spawn } from "node:child_process";

import * as p from "@clack/prompts";

export async function runCommand(
  cwd: string,
  bin: string,
  args: string[],
  labels: { running: string; done: string },
): Promise<boolean> {
  const spin = p.spinner();
  spin.start(labels.running);
  const output: string[] = [];
  const code = await new Promise<number>((done) => {
    const child = spawn(bin, args, { cwd, shell: process.platform === "win32" });
    child.stdout.on("data", (chunk: Buffer) => output.push(chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => output.push(chunk.toString()));
    child.on("error", (error) => {
      output.push(error.message);
      done(1);
    });
    child.on("close", (exitCode) => done(exitCode ?? 1));
  });
  if (code === 0) {
    spin.stop(labels.done);
    return true;
  }
  spin.error(`${bin} ${args.join(" ")} failed`);
  p.log.error(output.join("").trim().split("\n").slice(-15).join("\n"));
  return false;
}
