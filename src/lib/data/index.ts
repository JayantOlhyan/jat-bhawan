import type { Repos } from "./repos";
import { createHttpRepos } from "./http/repos";

/**
 * Browser entry point to the data layer: HttpRepos, which forwards each call
 * to /api/rpc. Server code (Server Components, route handlers) imports
 * getServerRepos() from "@/lib/data/server" instead.
 */

let browserRepos: Repos | null = null;

export function getRepos(): Repos {
  if (typeof window === "undefined") {
    throw new Error('getRepos() is for the browser. On the server, import getServerRepos from "@/lib/data/server".');
  }
  return (browserRepos ??= createHttpRepos());
}

export type { Repos } from "./repos";
