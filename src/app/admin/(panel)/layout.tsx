import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/AdminNav";
import { getAdmin } from "@/lib/admin-auth";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  // Defence in depth: the proxy already gates /admin, this re-checks on the server.
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return (
    <>
      <AdminNav email={admin.email} />
      <main className="container-site max-w-7xl py-6">{children}</main>
    </>
  );
}
