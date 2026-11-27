import { BookingPdf } from "@/lib/pdf/documents";
import { notFound, pdfRepos, pdfResponse } from "@/lib/pdf/serve";

/** Booking confirmation. Admins only (it carries the booker's mobile); the office prints or WhatsApps it. */
export async function GET(_req: Request, ctx: RouteContext<"/api/pdf/booking/[id]">) {
  const { id } = await ctx.params;
  const { repos, admin } = await pdfRepos();
  if (!admin && process.env.NEXT_PUBLIC_SUPABASE_URL) return new Response("Sign in as an admin.", { status: 403 });
  const b = (await repos.bookings.list()).find((x) => x.id === id);
  if (!b) return notFound();
  const [resources, trust] = await Promise.all([repos.resources.list(), repos.trust.get()]);
  return pdfResponse(BookingPdf({ b, resource: resources.find((r) => r.id === b.resourceId) ?? (b.resourceId ? undefined : resources.find((r) => r.kind === "hall")), trust }), `booking-${b.bookingNo ?? id}.pdf`, { private: true });
}
