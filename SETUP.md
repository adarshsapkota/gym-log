# Gym Log: setup guide

You need two free accounts: **Supabase** (database and photo storage) and **GitHub** (hosts the app and redeploys it automatically).
Do the steps in order. About 20 to 30 minutes the first time.

---

## Part 1: Supabase (database and storage)

### Existing installs: exercise pairing
If Add exercise fails or superset selections do not save on a database created
before exercise pairing was added, run `migrations/202612170001_exercise_supersets.sql`
once in the Supabase SQL Editor. New installs already get this column from
`supabase_setup.sql`.

### Muscle Explorer tables
1. In **SQL Editor**, run `migrations/202612150001_muscle_explorer.sql`.
2. Run `seed_muscle_explorer.sql` to add the public muscle and exercise catalog.
3. The catalog is public read-only through RLS. Keep all write operations in the SQL Editor/dashboard or service role.
4. The exercise catalog table is named `muscle_exercises` because this app already has a separate `exercises` table for workout plans. The Explorer reads from `muscle_exercises`.
5. To add the muscle-region explanations, rerun the migration and seed files after updating the app. Both are safe to rerun.

The Explorer is available from the **Muscles** item in the app's bottom navigation. In this repository the UI is a single-page vanilla JavaScript app, so its route/menu entry is the `tabs` list in `index.html`'s `renderShell()` function; `muscle-explorer.js` implements the feature.

The Explorer uses `assets/anatomy-front.png` and `assets/anatomy-back.png`, transparent-background versions of the images supplied for this project. The `regions` JSONB field in `muscles` stores the explanations for muscle heads and regions, so those descriptions load from Supabase with the muscle catalog.

### Optional AI Coach (Gemini or Claude)
The Coach page sends the user's question and recent workout/check-in stats to a Supabase Edge Function. Provider keys stay in Supabase and are never included in the GitHub Pages app. The app supports either provider or both.

1. Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then open a terminal in this repository.
2. Sign in and link the CLI to your Supabase project (find the project reference in the Supabase dashboard):
   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```
3. Deploy the function:
   ```sh
   npx supabase functions deploy coach --use-api --no-verify-jwt
   ```
4. In the Supabase dashboard, open **Edge Functions → Secrets** and add at least one provider key:
   - `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/app/apikey)
   - `ANTHROPIC_API_KEY` from the [Anthropic Console](https://console.anthropic.com/)
5. Open the app's **Coach** page, choose the provider whose key you added, and ask a question. The function defaults to the faster `gemini-3.5-flash-lite` and `claude-haiku-4-5-20251001` models; if needed, set `GEMINI_MODEL` or `ANTHROPIC_MODEL` in Edge Function secrets to a model enabled for your account.

The Coach keeps conversation history only in the current browser session. Each request includes up to 25 recent workout logs and 30 check-ins. It does not send progress photos or email addresses to the AI provider. The function verifies a signed-in session and applies a best-effort per-instance limit of 10 requests per minute.

### Manual Muscle Explorer checklist
- Open **Muscles** and confirm muscles load from Supabase.
- Toggle Front/Back and confirm the muscle map changes.
- Select a muscle with mouse, then use Tab and Enter/Space to select one by keyboard.
- Search a muscle by its name and an alias (for example, `pecs`) and confirm the view switches when needed.
- Confirm exercise details load only after selecting a muscle, and the best exercise has a gold badge and highlight.
- Apply difficulty and equipment filters; if the best option is filtered out, confirm the first remaining ranked match gets the gold highlight.
- Check a filter combination with no matches and confirm the empty message appears.
- Temporarily disable network access or use an invalid table name in a local test environment; confirm the retry control appears for failures.
- Check desktop side-by-side map/panel and the mobile exercise dialog layout.

### 1. Create the project
1. Go to supabase.com and sign up.
2. Tap **New project**, pick a name (for example `gym-log`), choose the region closest to you, and set a database password. Save the password somewhere safe.
3. Wait a minute or two until the project finishes setting up.

### 2. Create the tables
1. In the left menu open **SQL Editor** and tap **New query**.
2. Open `supabase_setup.sql` from this folder, copy everything, paste it in, and tap **Run**.
3. You should see "Success". This creates your tables, a private storage bucket called `workout-media`, and the rules that keep your data private.

### 3. Sign-in settings
1. Open **Authentication** and look for the sign-in / providers settings. Make sure **Email** is on.
2. For the simplest start, turn **off** "Confirm email". If you leave it on, tap the link in the email before you sign in.
3. Later, after you have created your own account in the app, turn **off** new sign-ups here so nobody else can register.

### 4. Copy your two keys
1. Open **Project Settings**, then **API** (it may be called Data API or API Keys).
2. Copy the **Project URL**.
3. Copy the **anon** key (newer projects may call it "publishable"). Never use the secret / service_role key.
4. Keep these two values handy for Part 2.

---

## Part 2: GitHub (hosting + automatic deploys)

The included pipeline (`.github/workflows/deploy.yml`) does this every time you save a change:
checks the code for errors, puts your Supabase keys into the app, and publishes it to a web link.

### 5. Create the repository
1. Sign up at github.com.
2. Tap **New repository**. Name it `gym-log`.
3. Choose **Public**. (Free GitHub Pages needs a public repository. Your workout data is not in the repository; it lives in Supabase behind your login.)
4. Create it.

### 6. Upload the app files
**On a computer (easiest):**
1. In the new repository tap **Add file**, then **Upload files**.
2. Drag in everything from the unzipped `gym-log-app` folder, including the hidden `.github` folder (press Cmd+Shift+. on Mac or turn on "Hidden items" on Windows to see it).
3. Tap **Commit changes**.

**If you can't upload the hidden folder (or you are on a phone):**
1. Upload all the other files with **Add file, Upload files**.
2. Then tap **Add file, Create new file**. In the name box type exactly `.github/workflows/deploy.yml` (the slashes create the folders).
3. Open `deploy-workflow.yml` from this folder, copy all of it, paste it into the new file, and commit.

Leave `config.js` as it is (with the placeholders). The pipeline fills in your real keys when it builds.

### 7. Add your Supabase keys as secrets
1. In the repository open **Settings**, then **Secrets and variables**, then **Actions**.
2. Tap **New repository secret**. Name: `SUPABASE_URL`. Value: your Project URL. Save.
3. Tap **New repository secret** again. Name: `SUPABASE_ANON_KEY`. Value: your anon key. Save.

### 8. Turn on GitHub Pages
1. In the repository open **Settings**, then **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.

### 9. Run the pipeline
1. Open the **Actions** tab. If the "Deploy Gym Log" workflow did not start by itself, open it and tap **Run workflow**.
2. Wait about a minute for a green check. A red X means a step failed: tap it to read the message (most often a missing secret).
3. Your app is now live at `https://YOUR-GITHUB-USERNAME.github.io/gym-log/`.

### 10. Tell Supabase your link (only if you kept email confirmation on)
1. In Supabase open **Authentication**, then **URL Configuration**.
2. Set **Site URL** to your app link from step 9.

---

## Part 3: Install and use

### 11. Install on your phone
- **iPhone (Safari):** open your link, tap Share, then **Add to Home Screen**.
- **Android (Chrome):** open your link, tap the menu, then **Install app** or **Add to Home screen**.

### 12. First sign-in
1. Open Gym Log from your home screen and tap **Create account**.
2. Your 6-day plan is added automatically. Week 1 starts today. To change that, tap the gear icon.

### Using it
- **Today:** pick the day, enter weight and reps, tap **Save**. Last week's numbers are pre-filled.
- **Photo / video:** attach it to the exercise right there.
- **Search:** type an exercise (bench) or a day (push, legs) to see its photos and videos. Tap one to open it.
- **Save to phone:** open a photo or video and tap **Save to phone**.
- **Progress** and **Check-in:** daily weight, yesterday’s steps, a feeling, optional notes, and one photo per day.

### Existing Supabase projects: daily check-in update
Before deploying the daily check-in version, run `daily_checkins_migration.sql` once in Supabase **SQL Editor**. It adds a date-based table and leaves your older weekly check-ins untouched. New installs get this table from `supabase_setup.sql`.

### Sending Apple Watch data from iPhone
The Watch writes steps and weight to Apple Health. An iPhone **Shortcuts** personal automation can read yesterday’s step total and today’s weight on a schedule. To write those values into Gym Log automatically, Shortcuts also needs a private authenticated connection to the app’s Supabase database; the app currently has no Shortcut endpoint or credential handoff. Don’t put a Supabase service role key in a Shortcut. For now, enter the daily values in Check-in, or use Shortcuts to collect them and open Gym Log as a reminder. A safe fully automatic connection needs a small authenticated server endpoint (for example a Supabase Edge Function) and an app-specific secret; that endpoint can upsert only the signed-in user’s daily row.

---

## Part 4: Keep Supabase awake (free projects pause when unused)

A free Supabase project is paused after about a week with no activity. This keeps it active.
Every day a scheduled GitHub workflow calls your database, and each call adds 1 to a counter, so it always counts as real activity.

### 13. Add the counter to the database
1. In Supabase open **SQL Editor**, then **New query**.
2. Paste everything from `supabase_keepalive.sql` and tap **Run**.
   (If you set up with the newest `supabase_setup.sql`, this is already included and running it again does no harm.)

### 14. Add the daily workflow
1. If your upload included the hidden `.github` folder, `keepalive.yml` is already there. Skip to step 15.
2. Otherwise in the repository tap **Add file**, **Create new file**, type `.github/workflows/keepalive.yml` as the name, paste the contents of `keepalive-workflow.yml` from this folder, and commit.
3. It uses the same two secrets from step 7, so there is nothing else to add.

### 15. Test it once
1. Open the **Actions** tab, choose **Keep Supabase awake**, and tap **Run workflow**.
2. Open the finished run and the "Ping the database" step. It should say `HTTP 200, counter is now: 1`.
3. In Supabase **Table Editor**, open the `keepalive` table to see the counter and the time of the last ping. It goes up by 1 every day.

Good to know:
- If a run ever turns red, GitHub emails you. A 404 means step 13 was skipped. A paused project must be restored once from the Supabase dashboard.
- GitHub turns off scheduled workflows in repos with no activity for 60 days. The workflow re-enables itself on every run to prevent that. If it ever stops, open **Actions** and tap **Enable workflow**.
- Supabase may change its pausing rules, so check now and then that the project still shows as active. The simplest permanent fix is upgrading your plan, which you planned to do anyway.
- The ping function can be called by anyone who has your public key. The only thing it can do is add 1 to that counter.

---

## Changing the app later (the pipeline in action)
1. In GitHub open the file (for example `index.html`), tap the pencil icon, edit, and tap **Commit changes**.
2. Within about a minute the **Actions** tab shows the new deploy, and your app updates by itself. Close and reopen the app (or pull to refresh) to see it.
3. If a change breaks the JavaScript, the pipeline stops before publishing, so the live app stays as it was.

## Things to know
- Saving needs a connection. If a save fails, your numbers stay on screen so you can tap Save again.
- The free Supabase plan limits total storage and the size of each file (about 1 GB and 50 MB at the time this was written; check supabase.com/pricing). The app skips videos over 50 MB. Keep clips short.
- After 3 months you can upgrade your plan in Supabase without changing the app.
- Free Supabase projects can pause after a period of no activity. You can resume them from the dashboard.
- If the pipeline reports an outdated action version someday, update the version numbers in `.github/workflows/deploy.yml`.
