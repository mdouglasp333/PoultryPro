# Moving Stephens Poultry Farm off Replit (free hosting)

Where things go:

| Part | New home | Cost |
|---|---|---|
| The app (website + API) | **Render** free web service | Free |
| The database (all your farm records) | **Neon** free Postgres | Free, does not expire |
| The code | GitHub: `mdouglasp333/Chicken-Tracker` | Free |

Keep Replit running until step 5 is done and you have checked your data. Cancel it only after that.

---

## Step 1: Create the free database on Neon

1. Go to https://neon.com and sign up (no card needed).
2. Create a project. Pick the region closest to you (e.g. **AWS Europe (Frankfurt)**).
3. On the project dashboard click **Connect** and copy the connection string.
   It looks like `postgresql://neondb_owner:xxxx@ep-xxxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`
4. Keep it somewhere safe. This is your **NEON URL**.

## Step 2: Copy your data from Replit to Neon

Do this in Replit.

1. Open the **Database** tool, select the **production** database, open **Settings**, and copy its connection string.
   This is your **REPLIT URL**. Use the production one: it holds the records you entered on the live app.
2. Open the **Shell** tool and run the command below. Put your two URLs in place of the placeholders and keep the quotes:

```bash
pg_dump "REPLIT URL" --no-owner --no-privileges | psql "NEON URL"
```

3. It prints a lot of `CREATE TABLE` / `COPY` lines. That is normal.
   To check that it worked, run:

```bash
psql "NEON URL" -c "select count(*) from daily_records;"
```

The number should match what you have on the live app.

> If you see `server version mismatch`, ask the Replit Agent:
> "install a pg_dump that matches my production database version". Then run the command again.

> Anything you enter on the old Replit app after this point won't be copied.
> Avoid entering records until the new app is live, or repeat this step just before you switch.

## Step 3: Make sure GitHub has the latest code

GitHub only has your code from March, so Render would build an old version. In Replit:

1. Drag the files from Claude's zip into the Files panel, replacing the old ones:
   - `package.json` and `render.yaml` go in the top folder
   - `render-build.sh` goes in the `scripts` folder
   - `MOVING-TO-RENDER.md` (this guide) goes in the top folder
2. Open the **Git** tool, type a message such as "Move to Render", click **Commit**, then **Push**.
3. Open https://github.com/mdouglasp333/Chicken-Tracker and check that the latest commit is from today.

## Step 4: Create the app on Render

1. Go to https://render.com and sign up **with your GitHub account**.
2. Click **New +** → **Blueprint**, choose the `Chicken-Tracker` repository, and click **Apply**.
   Render reads `render.yaml` and sets everything up.
3. When it asks for **DATABASE_URL**, paste your **NEON URL**.
4. Wait for the build to finish (5–10 minutes the first time). When it says **Live**, open the
   `https://stephens-poultry-farm.onrender.com` link (the exact name may differ slightly).
5. Log in with your usual username and password. Your users came across with the data.

## Step 5: Check, then cancel Replit

- Open a few pages (Dashboard, Daily Records, Expenses, Reports) and confirm the numbers look right.
- Add a test record, then delete it.
- Once you're happy, unpublish the Replit deployment and cancel the paid plan.

---

## What to expect on the free plan

- **The first open after a quiet spell is slow.** After 15 minutes with no visitors the app goes to sleep, and the next visit takes about a minute to wake it.
  After that it's normal speed.
- **The database is permanent.** Neon free does not expire (1 GB storage, which is plenty for this app).
  Don't use Render's own free database, because it is deleted after 30 days.
- **Updates:** whenever new code is pushed to GitHub, Render rebuilds and redeploys automatically.

## If the build fails on Render

Open the failed deploy, copy the last 30 lines of the log, and send them to Claude.
