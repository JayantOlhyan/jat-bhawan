// Sets (or resets) the admin password. The admin signs in with the password only;
// behind it is one Supabase Auth user with a fixed address (see src/lib/admin-account.ts).
// Usage: npm run admin:create -- 'the-password'   (needs SUPABASE_SECRET_KEY in .env.local)
import { createClient } from "@supabase/supabase-js";

const email = process.env.ADMIN_ACCOUNT_EMAIL || "admin@jat-samaj-najafgarh.in";
const password = process.argv[2];
if (!password || password.length < 10) {
  console.error("Usage: npm run admin:create -- '<password, 10+ characters>'");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.");
  process.exit(1);
}
const auth = createClient(url, key, { auth: { persistSession: false } }).auth.admin;
const { error } = await auth.createUser({ email, password, email_confirm: true, app_metadata: { role: "admin" } });
if (!error) {
  console.log("Admin password set. Sign in at /admin/login.");
  process.exit(0);
}
const { data: list } = await auth.listUsers({ perPage: 1000 });
const user = list?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
if (!user) {
  console.error(error.message);
  process.exit(1);
}
const { error: e2 } = await auth.updateUserById(user.id, { password, app_metadata: { role: "admin" }, ban_duration: "none" });
if (e2) {
  console.error(e2.message);
  process.exit(1);
}
console.log("Admin password changed. Sign in at /admin/login.");
