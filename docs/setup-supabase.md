# Setting up accounts and sync

The app runs without any of this: with no keys set, the Account section is hidden and everything stays on the device. Do these steps once to turn accounts on. Design: `docs/superpowers/specs/2026-11-17-accounts-sync-design.md`.

Menu names below are the Supabase dashboard's at the time of writing; if one has moved, search the dashboard for the setting's name.

## 1. Create the project

1. Sign up at supabase.com and create a new project (the free plan is enough). Pick the region closest to your users; Singapore for the Philippines.
2. Save the database password it asks for in a password manager. The app never uses it.

## 2. Create the table

1. Open **SQL Editor**, choose **New query**.
2. Paste the whole of `supabase/migrations/20261117000000_docs.sql` and press **Run**. It should finish with "Success. No rows returned".
3. Do the same with `supabase/migrations/20261210000000_limits.sql`: it caps a row at 64 KB and an account at 100 MB, so no one account can fill the project.
4. Do the same with `supabase/migrations/20261224000000_guards.sql`. It keeps an older version of a record from replacing a newer one, keeps a device from missing changes when two others send theirs at the same moment, counts a row's real size, and says outright who may read and write the table, which a new Supabase project no longer does by itself. The app works without it, only less safely, and running it again does no harm.
5. Open **Advisors → Security Advisor**. There should be no errors. Two warnings and one note are expected:
   - Signed-in users can run `delete_my_account`. That is what Delete account does, and it removes the caller's own account, never another.
   - Leaked password protection is off. Supabase offers it from the Pro plan up.
   - `public.doc_usage` has row-level security on and no policies. Only the database itself reads that table.

A project that is running already needs only the files it has not had yet, in the order of their names. Nobody has to stop using the app meanwhile. This query says which of the three it has had (`true`):

```sql
select to_regclass('public.docs') is not null as docs,
       to_regclass('public.doc_usage') is not null as limits,
       coalesce(pg_get_functiondef(to_regproc('public.docs_touch')) like '%clock_timestamp%', false) as guards;
```

## 3. Sign-in settings

Under **Authentication → Sign In / Providers**:

- **Email** provider: on.
- **Confirm email**: on.
- **Minimum password length**: 8.
- **Email OTP length**: 6. The app's code field accepts exactly six digits.
- **Allow anonymous sign-ins**: off.

Under **Authentication → Rate Limits**, keep the defaults, or lower them. Supabase's answer to a sign-up shows whether the email already has an account, whatever the app says about it, so these limits are what stop someone from checking a long list of emails. If that ever happens, turn on **Authentication → Attack Protection → CAPTCHA**.

Under **Authentication → Emails → Templates**, change two templates so they show a code and no link. The app has no page for a link to open. The code sits alone in a large box, the way GitHub's verification emails show it. Gmail recognises an email like this as a verification code and puts its own **Copy code** button above it; an email cannot carry a working copy button of its own, since email clients do not run scripts.

Set each template's subject too: `Your LET Prep code` for both.

**Confirm signup**

```html
<div style="max-width:480px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#2b261d">
  <h2 style="margin:0 0 8px">Confirm your email</h2>
  <p style="margin:0 0 16px">Your LET Prep verification code is:</p>
  <p style="margin:0 0 16px;padding:16px 20px;border-radius:12px;background:#eff1f5;text-align:center;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:10px">{{ .Token }}</p>
  <p style="margin:0;color:#5c564b">Type it into LET Prep to finish creating your account.</p>
</div>
```

**Reset password**

```html
<div style="max-width:480px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#2b261d">
  <h2 style="margin:0 0 8px">Reset your password</h2>
  <p style="margin:0 0 16px">Your LET Prep verification code is:</p>
  <p style="margin:0 0 16px;padding:16px 20px;border-radius:12px;background:#eff1f5;text-align:center;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:10px">{{ .Token }}</p>
  <p style="margin:0;color:#5c564b">Type it into LET Prep with your new password. If you did not ask for this, ignore this email.</p>
</div>
```

## 4. Give the app its two keys

1. Open **Project Settings → API Keys** (the project URL is under **Project Settings → Data API**).
2. Copy the **Project URL** and the **Publishable key** (it starts with `sb_publishable_`). Do not copy the secret key; the app must never have it.
3. In the project folder, create a file named `.env.local` (it is already ignored by git):

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxx
```

4. Restart the dev server. Settings now shows an **Account** section.

## 5. Check it works

Use two browsers (or one normal window and one private window) so each has its own data.

1. In the first, create an account, type the code from the email, and answer a Quick 10.
2. In the second, sign in with the same email. The answers appear in Stats.
3. Edit a question in the second, press **Sync now** in both, and see the edit in the first.
4. In **Table Editor → docs**, the rows belong to your user. With sample answers loaded, no row id starts with `demo-`.

## 6. Before other people use it

- **Email sender.** Supabase's built-in sender allows only a few emails an hour and is meant for testing. Under **Authentication → Emails → SMTP Settings**, connect your own sender (Resend, Brevo, or any SMTP service).
- **Host keys.** Add the same two variables to your host's environment settings (on Vercel: Project → Settings → Environment Variables), then redeploy.
- **Site URL.** Under **Authentication → URL Configuration**, set it to the production address.
- **Free plan pause.** Supabase pauses a free project after a week of little use, and emails you about a week before it does. The data is kept, and for up to a year you can bring it back with **Resume project** in the dashboard. Until then nobody can sign in or sync. The app stays open and works on every device that is signed in, and syncs by itself once the project is back.

## 7. Keep an eye on it

Nobody writes to you when a device stops syncing, so look now and then.

**Each account:** when it last signed in, when it last stored something, and how much it holds of its 100 MB. Run this in **SQL Editor**:

```sql
select u.email,
       u.last_sign_in_at,
       max(d.updated_at) as last_change,
       count(d.id) as records,
       round(coalesce(s.bytes, 0) / 1048576.0, 1) as mb
from auth.users u
left join public.docs d on d.user_id = u.id
left join public.doc_usage s on s.user_id = u.id
group by u.id, u.email, u.last_sign_in_at, s.bytes
order by last_change desc nulls last;
```

**The whole project:** **Reports** charts the size of the database and the traffic. The free plan holds 500 MB and sends 5 GB a month.

**Requests that were refused:** in **SQL Editor**, open the menu next to **Save** that says **Database**, choose **Logs**, and set its **Time range** to **Last 24 hours**: it starts at one hour, and the free plan keeps no more than a day. Then run this. It leaves out `/admin/`, the dashboard's own requests.

```sql
select timestamp,
  toInt32OrZero(log_attributes['response.status_code']) as status,
  log_attributes['request.path'] as path
from logs
where source = 'edge_logs'
  and toInt32OrZero(log_attributes['response.status_code']) >= 400
  and log_attributes['request.path'] not like '/admin/%'
order by timestamp desc
limit 100;
```

| Status | What it means | What to do |
|---|---|---|
| 400, 401 or 403, path `/auth/` | A wrong password or code, or a session that is over | Nothing. The app says so, or asks that person to sign in again |
| 401, path `/rest/` | Someone asked for records without a valid sign-in, and got none | Nothing, unless it goes on |
| 400, path `/rest/` | A record the database does not take, or an account that is full | Look at that account's MB. What is refused stays on the device, and Account says so |
| 402, any path | The project is over a limit of its plan | Look at Reports |
| 429 | Too many requests at once | Nothing, unless it goes on |
| 540 | The project is paused | Resume it |

**One person says it does not sync:** ask what **Settings → Account** says after "Reason". It is the service's own answer, often with the status in it.

## What is stored

One row per question, answer, mock exam and settings record, each tied to the account that wrote it. Row-level security lets an account read and write only its own rows. Sample answers and device-only values (last backup date, last drill) never leave the device. Deleting an account from Settings removes its rows.
