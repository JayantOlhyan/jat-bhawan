// Sets (or resets) the admin password. The admin signs in with the password only;
// behind it is one Supabase Auth user with a fixed address (see src/lib/admin-account.ts).
// Usage: npm run admin:create -- 'the-password'   (needs SUPABASE_SECRET_KEY and ADMIN_ACCOUNT_EMAIL in .env.local)
//        npm run admin:create -- --reset-2fa       (removes the authenticator, e.g. a lost phone)
import { createClient } from "@supabase/supabase-js";

const email = process.env.ADMIN_ACCOUNT_EMAIL;
if (!email) {
  console.error("Set ADMIN_ACCOUNT_EMAIL in .env.local (the same value as in the hosting environment).");
  process.exit(1);
}
const resetMfa = process.argv[2] === "--reset-2fa";
const password = process.argv[2];
if (!resetMfa && (!password || password.length < 10)) {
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

if (resetMfa) {
  const { data: list } = await auth.listUsers({ perPage: 1000 });
  const user = list?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (!user) {
    console.error(`No admin account ${email}.`);
    process.exit(1);
  }
  const { data } = await auth.mfa.listFactors({ userId: user.id });
  for (const f of data?.factors ?? []) {
    const { error } = await auth.mfa.deleteFactor({ id: f.id, userId: user.id });
    if (error) {
      console.error(error.message);
      process.exit(1);
    }
  }
  console.log(`Removed ${data?.factors?.length ?? 0} authenticator(s). Sign in with the password and set up 2-step sign-in again.`);
  process.exit(0);
}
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
