import type { Metadata } from "next";
import { PasswordAdmin } from "@/components/admin/PasswordAdmin";

export const metadata: Metadata = { title: "Password" };

export default function Page() {
  return <PasswordAdmin />;
}
