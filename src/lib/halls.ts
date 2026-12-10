import type { Hall } from "./data/types";

/**
 * Jat Bhawan, Najafgarh has two halls of 400 guests each: one on the ground
 * floor and one in the basement. Each can hold its own booking for a date and
 * slot (the clash rule is per hall, migration 0018). Labels live in messages
 * (Calendar.halls.<key>); the English ones are repeated here for the
 * English-only admin.
 */
export const HALLS: readonly Hall[] = ["ground", "basement"];

export const HALL_LABEL_EN: Record<Hall, string> = { ground: "Ground floor hall", basement: "Basement hall" };

export const isHall = (v: unknown): v is Hall => (HALLS as readonly unknown[]).includes(v);
