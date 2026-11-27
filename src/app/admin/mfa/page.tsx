import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MfaForm } from "@/components/admin/auth/MfaForm";
import { isLive } from "@/lib/supabase/env";
import { adminSession } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "2-step sign-in" };

export default async function MfaPage() {
  if (!isLive) redirect("/admin");
  const s = await adminSession();
  if (s.state === "anonymous") redirect("/admin/login");
  if (s.state === "not_admin") redirect("/admin/login?error=not_admin");
  if (s.state === "ok") redirect("/admin");
  return (
    <main className="container-site flex max-w-md flex-col py-16">
      <h1 className="text-[2rem]">2-step sign-in</h1>
      <hr className="rule-mark mt-2" />
      <MfaForm />
    </main>
  );
}
