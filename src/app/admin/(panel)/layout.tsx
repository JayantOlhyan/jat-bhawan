import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/AdminNav";
import { isGoogleAdmin } from "@/lib/admin-account";
import { getAdminSession } from "@/lib/admin-auth";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  // Defence in depth: the proxy already gates /admin, this re-checks on the server.
  const s = await getAdminSession();
  if (s.state === "anonymous") redirect("/admin/login");
  if (s.state === "needs_mfa") redirect("/admin/mfa");
  return (
    <>
      <AdminNav email={s.admin.email} />
      {/* The Google account is guarded by Google's own 2-step verification. */}
      {!s.mfa && !isGoogleAdmin(s.admin.email) && (
        <div className="container-site max-w-7xl pt-4">
          <p role="status" className="rounded-md border border-warn bg-warn-tint p-3 text-warn" data-testid="mfa-off">
            <strong>2-step sign-in is off.</strong> Anyone with the password can open this panel.{" "}
            <Link href="/admin/mfa" className="font-semibold text-warn">Turn it on</Link> with an authenticator app on your phone.
          </p>
        </div>
      )}
      <main className="container-site max-w-7xl py-6">{children}</main>
    </>
  );
}
