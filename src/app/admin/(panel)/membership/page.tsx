import type { Metadata } from "next";
import { MembershipAdmin } from "@/components/admin/MembershipAdmin";

export const metadata: Metadata = { title: "Membership" };

export default function Page() {
  return <MembershipAdmin />;
}
