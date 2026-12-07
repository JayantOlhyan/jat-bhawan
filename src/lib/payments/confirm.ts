import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { revalidateDonations } from "../data/cache";
import { createSupabaseRepos } from "../data/supabase/repos";
import type { Donation } from "../data/types";
import { sendReceipt } from "../notify";

/**
 * Marks a donation paid (allocating its receipt number) after the payment
 * has been proven, then sends the e-receipt once. Safe to call twice (the
 * checkout handler and the webhook both may): the second call changes nothing.
 */
export async function confirmPayment(donationId: string, paymentRef: string): Promise<Donation> {
  const repos = createSupabaseRepos();
  const before = await repos.donations.get(donationId);
  if (!before) throw new Error("Donation not found");
  const d = await repos.donations.verify(donationId, paymentRef);
  if (before.status !== "verified") {
    revalidateDonations();
    revalidatePath("/", "layout");
    after(() => sendReceipt(d.id, { onlyIfUnsent: true }));
  }
  return d;
}
