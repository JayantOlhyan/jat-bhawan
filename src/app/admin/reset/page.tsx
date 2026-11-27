import type { Metadata } from "next";
import { ResetForm } from "@/components/admin/auth/ResetForm";

export const metadata: Metadata = { title: "Set password" };

export default function ResetPage() {
  return (
    <main className="container-site flex max-w-md flex-col py-16">
      <h1 className="text-[2rem]">Set your password</h1>
      <hr className="rule-mark mt-2" />
      <ResetForm />
    </main>
  );
}
