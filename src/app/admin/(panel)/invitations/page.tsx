import type { Metadata } from "next";
import { Suspense } from "react";
import { InvitationsAdmin } from "@/components/admin/InvitationsAdmin";

export const metadata: Metadata = { title: "Invitations" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-ink-soft">Loading…</p>}>
      <InvitationsAdmin />
    </Suspense>
  );
}
