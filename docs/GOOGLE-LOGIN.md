# Switch on one-tap Google sign-in

Done once, in about ten minutes, by the person who owns the Supabase project. After this the office opens `/admin`, taps **Sign in with Google**, and is in. No password.

Until it is done, the sign-in page shows only the password box and says that Google is not switched on yet. It notices the change by itself within a minute or so.

## 1. Google: make the key

1. Open <https://console.cloud.google.com> with the trust's Gmail account. Make a project (any name, e.g. "Jat Bhawan").
2. Search for **Google Auth Platform** and press **Get started**. App name: `Jat Bhawan`. Support and contact email: the trust's Gmail. Audience: **External**.
3. **Audience** → **Publish app**, so that it says "In production". Only the name and email are read, so Google does not need to review it.
4. **Clients** → **Create client** → type **Web application**. Under **Authorised redirect URIs** add exactly:

   ```text
   https://geojuiasluxfdderhiar.supabase.co/auth/v1/callback
   ```

5. Press **Create**. Keep the window open: it shows the **Client ID** and **Client secret**. The secret goes only into Supabase in the next step, never into the code, a chat or an email.

## 2. Supabase: turn it on

1. Open the project → **Authentication** → **Sign In / Providers** → **Google**. Switch it on, paste the Client ID and Client secret, press **Save**.
2. **Authentication** → **URL Configuration** → **Redirect URLs**: add

   ```text
   https://jat-samaj-najafgarh.in/api/admin/callback
   ```

   and, to try it on a computer, `http://localhost:3000/api/admin/callback`.

## 3. Try it

Open `/admin/login` and tap **Sign in with Google**. The first sign-in with the trust's Gmail gives that account the admin role. Any other Google account is refused and its sign-in is deleted.

## Who may sign in

Only `jaatsabhanajafgarh@gmail.com`. To change it or allow more people, set `ADMIN_GOOGLE_EMAIL` on the server (Netlify → Environment variables), with commas between addresses, then deploy again:

```text
ADMIN_GOOGLE_EMAIL=first@gmail.com,second@gmail.com
```

This is deliberately not in Admin → Settings: anyone who got into the panel once could otherwise let themselves in for good.

Anyone who can open one of these Gmail accounts can open the admin. Keep Google's own 2-Step Verification on for each of them.
