import type { Metadata } from "next";
import { AdminsAdmin } from "@/components/admin/AdminsAdmin";
import { getAdmin } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Admins" };

export default async function Page() {
  const me = await getAdmin();
  return <AdminsAdmin meId={me?.id ?? ""} />;
}
