import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import hi from "../../messages/hi.json";
import { clientMessages, SERVER_ONLY_NAMESPACES } from "./client-messages";

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

const clientFiles = sourceFiles(path.join(__dirname, "..")).filter((f) => /^\s*["']use client["']/.test(fs.readFileSync(f, "utf8")));

describe("client messages", () => {
  it("leaves out only namespaces no client component reads", () => {
    const used = clientFiles.flatMap((f) =>
      [...fs.readFileSync(f, "utf8").matchAll(/useTranslations\(\s*["'`]([A-Za-z]+)/g)].map((m) => ({ file: path.basename(f), ns: m[1] })),
    );
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((u) => SERVER_ONLY_NAMESPACES.has(u.ns))).toEqual([]);
  });

  it("has no client component that needs every namespace", () => {
    const whole = clientFiles.filter((f) => /useTranslations\(\s*\)|useMessages\(/.test(fs.readFileSync(f, "utf8")));
    expect(whole.map((f) => path.basename(f))).toEqual([]);
  });

  it("keeps every other namespace and drops the server-only ones", () => {
    const out = clientMessages(hi);
    for (const ns of Object.keys(hi)) expect(ns in out).toBe(!SERVER_ONLY_NAMESPACES.has(ns));
  });
});
