// Creates (or promotes) an admin account. Needs SUPABASE_SECRET_KEY in .env.local.
// Usage: node --env-file=.env.local scripts/create-admin.mjs you@example.org 'a-long-password'
import { createClient } from "@supabase/supabase-js";

const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 10) {
  console.error("Usage: node --env-file=.env.local scripts/create-admin.mjs <email> <password, 10+ characters>");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.");
  process.exit(1);
}
const auth = createClient(url, key, { auth: { persistSession: false } }).auth.admin;
const { data, error } = await auth.createUser({ email, password, email_confirm: true, app_metadata: { role: "admin" } });
if (!error) {
  console.log(`Admin created: ${data.user.email}`);
  process.exit(0);
}
const { data: list } = await auth.listUsers({ perPage: 1000 });
const user = list?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
if (!user) {
  console.error(error.message);
  process.exit(1);
}
const { error: e2 } = await auth.updateUserById(user.id, { password, app_metadata: { role: "admin" } });
if (e2) {
  console.error(e2.message);
  process.exit(1);
}
console.log(`Existing user promoted to admin (password updated): ${email}`);
