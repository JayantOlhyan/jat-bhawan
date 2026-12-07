import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MfaForm } from "@/components/admin/auth/MfaForm";
import { getAdminSession } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "2-step sign-in" };

/**
 * 2-step sign-in. With an authenticator already set up: enter its 6-digit code.
 * Without one (from the panel's "Turn it on"): scan the QR code, then enter a code.
 */
export default async function MfaPage() {
  const s = await getAdminSession();
  if (s.state === "anonymous") redirect("/admin/login");
  if (s.state === "ok" && s.mfa) redirect("/admin");
  return (
    <main className="container-site flex max-w-md flex-col py-16">
      <h1 className="text-[2rem]">2-step sign-in</h1>
      <hr className="rule-mark mt-2" />
      <MfaForm mode={s.state === "needs_mfa" ? "challenge" : "enrol"} />
    </main>
  );
}
