import type { Metadata } from "next";
import { HallsAdmin } from "@/components/admin/HallsAdmin";

export const metadata: Metadata = { title: "Halls & rooms" };

export default function Page() {
  return <HallsAdmin />;
}
