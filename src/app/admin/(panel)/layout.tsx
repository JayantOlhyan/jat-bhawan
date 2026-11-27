import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/AdminNav";
import { ADMIN_COOKIE, isValidAdminCookie } from "@/lib/admin-auth";
import { isLive } from "@/lib/supabase/env";
import { adminSession } from "@/lib/supabase/server";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  let role: "super" | "approver" | "viewer" = "super";
  let email: string | undefined;
  if (isLive) {
    // Full check on every admin page: verified user + admins row + 2-factor.
    const s = await adminSession();
    if (s.state === "anonymous") redirect("/admin/login");
    if (s.state === "not_admin") redirect("/admin/login?error=not_admin");
    if (s.state === "needs_mfa") redirect("/admin/mfa");
    role = s.admin.role;
    email = s.admin.email;
  } else {
    const ok = await isValidAdminCookie((await cookies()).get(ADMIN_COOKIE)?.value);
    if (!ok) redirect("/admin/login");
  }
  return (
    <>
      <AdminNav role={role} email={email} />
      <main className="container-site max-w-7xl py-6">{children}</main>
    </>
  );
}
