## Deploying this project on Vercel (Node.js + PostgreSQL)

This project uses an Express backend and a persistent PostgreSQL database. It is **not** a static-site upload.

1. Create a hosted PostgreSQL database (for example, Neon or Supabase) and copy its connection string. Use the provider's pooled connection string if it offers one.
2. Import this project into Vercel from GitHub. Select the project root (the folder containing `package.json` and `vercel.json`).
3. In Vercel → Project → Settings → Environment Variables, add:
   - `DATABASE_URL`: your PostgreSQL connection string (keep it private).
   - `ADMIN_EMAIL`: the admin login email.
   - `ADMIN_PASSWORD`: a strong password of at least 8 characters.
   - `NODE_ENV`: `production`.
4. Redeploy the project. The first request creates the tables and seeds the initial event content and admin account.
5. Open the deployed site and `/admin`. Confirm a test booking appears in the admin panel before sharing the link.

**Important:** Vercel's serverless filesystem is temporary, so this project is configured to require PostgreSQL on Vercel. Do not deploy it with SQLite. If your existing Render PostgreSQL database is still active, you may use its **External Database URL** as `DATABASE_URL` to keep the same bookings and settings. If you create a new database instead, existing Render bookings/settings are not copied automatically; export and migrate them before switching the live domain. Keep the Render service and database intact until the Vercel version has been tested.

Vercel Function request bodies are limited, so image uploads in this build are capped at 4 MB.

---

# New Year Party 2027 – Booking Website
**WAHH MEDIA × THE KAUSHALYA REGENCY**

A full website with a public booking page, a WhatsApp booking flow, a database and an admin panel.

- **Public site:** `https://YOUR-LINK/` (share this link with everyone)
- **Admin panel:** `https://YOUR-LINK/admin`

---

## Updating a site that is already live (v2 smart booking update)
Your bookings, admin login, banners, logos and Render settings are all kept. The database gets new columns automatically, and no old records are deleted.

1. Open your `wahh-newyear-2027` repository on GitHub.
2. Click **Add file → Upload files**.
3. Unzip the new ZIP. Drag **everything inside the folder** into the upload area (`src`, `public`, `seed`, `package.json`, `render.yaml`, and the rest). GitHub replaces the old files.
4. Click **Commit changes**. Render redeploys automatically in 2–4 minutes. The website link stays the same.
5. Open your site, press refresh, and check the new booking section. Then open `/admin` and check Bookings.

> Bookings made before the update show as **"General (old form)"** in the admin panel.

## Booking categories and price rules
| Category | Price | Rules |
|---|---|---|
| Individual – Single Boy | ₹299 per person | Exactly 1 boy |
| Individual – Single Girl | ₹299 per person | Exactly 1 girl |
| Individual – Only Boys Group | ₹299 per person | 2–50 boys. Only the number of people is asked |
| Individual – Only Girls Group | ₹299 per person | 2–50 girls. Only the number of people is asked |
| Couple | ₹499 per couple | Only the number of couples is asked. Each couple is 1 male + 1 female |
| Family | ₹999 for 5 members | Exactly 5 members, with at least 1 female. All-male groups are rejected with a clear message |
| Family, more than 5 members | Custom quote | No fixed price. Sends a "Custom Family Price Request" on WhatsApp so you can quote a price |

- **No mixing:** boys and girls can't be mixed in an Individual / Group booking. The server rejects any attempt.
- **Same rules everywhere:** the live price calculator and the server use the same rules file (`src/pricing.js`). The server always recalculates the price, so a wrong price can't be submitted.
- **Changing prices:** go to Admin → Event Details → **Booking package prices**.
- **Status stays manual:** every booking is saved as **Pending**. Opening WhatsApp never marks a booking as confirmed.

## Put it online (free, about 10 minutes)

You need two free accounts: **GitHub** (it stores the code) and **Render** (it runs the website).

### Step 1: Upload the code to GitHub
1. Go to https://github.com and sign up or log in.
2. Click **+** (top right) → **New repository**. Name it `wahh-newyear-2027`, choose **Private**, then click **Create repository**.
3. On the next page, click **uploading an existing file**.
4. Unzip `wahh-newyear-2027.zip` on your computer. Open the folder, select **everything inside it** (`src`, `public`, `seed`, `package.json`, `render.yaml`, and the rest), and drag it into the GitHub page.
5. Click **Commit changes**.

### Step 2: Deploy on Render
1. Go to https://render.com and click **Get Started**. Sign up **with GitHub**.
2. Open https://dashboard.render.com/blueprints and click **New Blueprint Instance**.
3. Connect your `wahh-newyear-2027` repository.
4. Render shows two fields. Fill them in:
   - `ADMIN_EMAIL`: the email you'll use to log in to the admin panel
   - `ADMIN_PASSWORD`: a strong password (at least 8 characters)
5. Click **Apply**. The first build takes 3–5 minutes.
6. Open the **wahh-newyear-2027** service. Your public link is shown at the top, for example
   `https://wahh-newyear-2027.onrender.com`. **This is the link to share.**

> **Custom domain (optional):** In Render, go to Settings → Custom Domains to use a name like `party.wahhmedia.in`.

### Good to know about the free plan
- **Wake-up delay:** On the free plan, the site goes to sleep after 15 minutes with no visitors. The next visitor waits about 30–50 seconds while it wakes up.
  - To avoid this during ticket sales, upgrade the web service to **Starter** ($7/month) in Render.
  - Or add a free uptime monitor (for example https://uptimerobot.com) that opens `https://YOUR-LINK/healthz` every 5 minutes.
- **Database expiry:** Render's free database **expires 30 days after you create it**. That's enough for the 31 Dec event.
  - Before it expires, download your bookings from Admin → Bookings → **Download Excel / CSV**.
  - To keep the data longer, upgrade the database in Render.
- **Image storage:** All uploaded banners and logos are stored in the database, so they stay safe when the site restarts or is redeployed.

---

## Using the admin panel (`/admin`)
| Section | What you can do |
|---|---|
| **Bookings** | See every enquiry (name, mobile, people, message). Mark each one Pending / Contacted / Confirmed / Cancelled. Open the person's WhatsApp, search, and download Excel/CSV. |
| **Hero Banners** | Upload up to 3 banners. Replace, delete, reorder (↑/↓), or show/hide each one. The best size is 2000×1000 px. Images are compressed automatically. |
| **Event Details** | Change the title, date and time text, the countdown time, price, venue, map location, description and activities (with icons). |
| **WhatsApp** | Change the booking WhatsApp number, the contact numbers shown on the site, and the pre-filled message template (with a live preview). |
| **Sponsors** | Add, rename, replace or remove sponsor and creative-partner logos. |
| **General Settings** | Change the website logo, browser/Google title, share description, footer text, social links and your admin email/password. |

Every change goes live on the website as soon as you save. You never need to edit code.

**How booking works:**
1. A visitor fills in the form.
2. The enquiry is saved as **Pending** in your admin panel.
3. WhatsApp opens on their phone with the booking message ready, addressed to your booking number.
4. The visitor must tap **Send**. The website tells them that their entry is confirmed only after you reply.

---

## Run on your own computer or server (optional)
Requires Node.js 22.5 or newer.
```bash
npm install
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=YourStrongPass npm start
# open http://localhost:3000 and http://localhost:3000/admin
```
- Without `DATABASE_URL`, it uses a local SQLite file at `data/site.db`.
- With `DATABASE_URL`, it uses PostgreSQL.
- If `ADMIN_PASSWORD` isn't set on the first run, a random password is printed in the server log.

**Tech:** Node.js + Express, PostgreSQL/SQLite, images optimised to WebP with sharp.
- Admin logins use bcrypt passwords and a signed httpOnly cookie.
- Login and booking requests are rate-limited, and admin routes are protected against cross-site requests.
- Pages are server-rendered with SEO meta tags, Open Graph tags (for WhatsApp/Instagram previews) and Google Event schema.
- Also includes `robots.txt` and `sitemap.xml`.
