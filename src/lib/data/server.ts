import "server-only";
import { cache } from "react";
import type { Repos } from "./repos";
import { createSupabaseRepos } from "./supabase/repos";

/** Server entry point to the data layer: SupabaseRepos with the secret key. */
export const getServerRepos = cache((): Repos => createSupabaseRepos());

export type { Repos } from "./repos";
