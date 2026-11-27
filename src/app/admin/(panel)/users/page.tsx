import type { Metadata } from "next";
import { UsersAdmin } from "@/components/admin/UsersAdmin";

export const metadata: Metadata = { title: "Admins & log" };

export default function Page() {
  return <UsersAdmin />;
}
