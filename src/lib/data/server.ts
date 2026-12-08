import "server-only";
import { cache } from "react";
import type { Repos } from "./repos";
import { createSupabaseRepos } from "./supabase/repos";

/**
 * Server entry point to the data layer: SupabaseRepos with the secret key.
 * One instance per request (React cache), reading the public donation list
 * through the "donations" data-cache tag.
 */
export const getServerRepos = cache((): Repos => createSupabaseRepos(undefined, { cachePublic: true }));

export type { Repos } from "./repos";
