import type { Metadata } from "next";
import { InvitationsAdmin } from "@/components/admin/InvitationsAdmin";

export const metadata: Metadata = { title: "Invitations" };

export default function Page() {
  return <InvitationsAdmin />;
}
