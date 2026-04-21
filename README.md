# 🛡️ GUARDIAN SOS v2
### Emergency Response & SOS Alert System

**Stack:** Node.js + Express · Supabase (Auth + PostgreSQL) · Leaflet.js · Twilio SMS · Netlify

---

## ✨ New in v2
- 📱 **Mobile-first UI** — bottom tab navigation, touch-optimized, installable as PWA
- 📲 **SMS Notifications** — Twilio sends real SMS to emergency contacts on SOS
- 🗺️ **Live Location Map** — Admin sees active SOS alerts plotted on a real-time map
- 📍 **Live GPS Push** — User's location updates every few seconds during active alert
- 🔔 **Notification Modal** — Shows which contacts were notified after SOS
- 🗂️ **Notification History** — Every notification logged in DB

---

## 📁 Project Structure

```
guardian/
├── server.js                    ← Express app (also used by Netlify Function)
├── netlify.toml                 ← Netlify config
├── .env.example                 ← Copy to .env
├── supabase_schema.sql          ← Run in Supabase SQL Editor
├── package.json
│
├── middleware/
│   └── supabase.js              ← Auth + Admin middleware
│
├── routes/
│   ├── auth.js                  ← Login, signup
│   ├── users.js                 ← Profile, medical, contacts
│   ├── alerts.js                ← SOS trigger + Twilio SMS + live location
│   └── admin.js                 ← Admin stats, live map, user CRUD
│
├── netlify/
│   └── functions/
│       └── api.js               ← Wraps Express for Netlify serverless
│
└── public/
    ├── index.html               ← Login / Register
    ├── dashboard.html           ← SOS button + emergency types
    ├── profile.html             ← Personal / Medical / Contacts
    ├── history.html             ← Alert history
    ├── admin.html               ← Admin: stats, live map, users, alerts
    ├── manifest.json            ← PWA manifest
    ├── css/styles.css           ← Mobile-first styles
    └── js/
        ├── config.js            ← API helpers, utils
        ├── auth.js              ← Login/signup/logout
        ├── dashboard.js         ← SOS logic, countdown, notifications
        ├── profile.js           ← Profile/medical/contacts
        ├── history.js           ← Alert history
        └── admin.js             ← Admin panel + Leaflet live map
```

---

## ⚙️ PHASE 1 — Create Supabase Project

1. Go to **[supabase.com](https://supabase.com)** → Sign up → **New Project**
2. Name: `guardian-sos` · Choose your region · Set a database password
3. Wait ~2 minutes for it to initialize

### Get your API keys:
Go to **Settings → API** and copy:
- **Project URL** → `https://xxxxx.supabase.co`
- **anon/public key** → long `eyJ...` string
- **service_role key** → different long `eyJ...` string *(keep SECRET)*

---

## ⚙️ PHASE 2 — Set Up Database

1. Supabase Dashboard → **SQL Editor** → **New query**
2. Open `supabase_schema.sql`, copy ALL contents, paste → **Run**
3. You should see: `Success. No rows returned`
4. Go to **Table Editor** — you should see 5 tables:
   - `profiles`, `medical_records`, `emergency_contacts`, `sos_alerts`, `alert_notifications`

---

## ⚙️ PHASE 3 — Create Admin User

1. Supabase Dashboard → **Authentication → Users** → **Add user → Create new user**
   - Email: `admin@guardian.com`
   - Password: (strong password)
   - ✅ Auto Confirm User → **Create User**

2. Click on the created user, copy the **UUID** (looks like `b3f2c1d4-5e6f-...`)

3. Go to **SQL Editor → New query**, paste (replace UUID):
```sql
INSERT INTO profiles (id, full_name, role, phone)
VALUES ('PASTE-UUID-HERE', 'Administrator', 'admin', '+910000000000');
```
Click **Run**.

---

## ⚙️ PHASE 4 — Configure Environment

```bash
cp .env.example .env
```

Fill in `.env`:
```env
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_ANON_KEY=eyJ...your-anon-key...
SUPABASE_SERVICE_ROLE_KEY=eyJ...your-service-role-key...
PORT=3000

# Optional — for real SMS
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+1xxxxxxxxxx
```

Open `public/js/config.js` and replace at the top:
```js
const SUPABASE_URL  = 'https://xxxxx.supabase.co';
const SUPABASE_ANON = 'eyJ...your-anon-key...';
```

---

## ⚙️ PHASE 5 — Run Locally

```bash
npm install
npm run dev
```

Open **http://localhost:3000** ✅

---

## 🚀 DEPLOY TO NETLIFY (Step-by-Step)

### Step 1 — Push to GitHub
```bash
git init
git add .
git commit -m "Guardian SOS v2 initial commit"
```
Go to **github.com** → **New repository** → Name it `guardian-sos` → **Create**

```bash
git remote add origin https://github.com/YOUR_USERNAME/guardian-sos.git
git branch -M main
git push -u origin main
```

### Step 2 — Connect to Netlify
1. Go to **[netlify.com](https://netlify.com)** → Sign up/Login → **Add new site → Import an existing project**
2. Click **GitHub** → Authorize → Choose your `guardian-sos` repository
3. Build settings (Netlify will auto-detect from `netlify.toml`):
   - **Build command:** `echo 'Static site'`
   - **Publish directory:** `public`
   - **Functions directory:** `netlify/functions`
4. Click **Deploy site** (it will fail — we need env vars first)

### Step 3 — Add Environment Variables in Netlify
1. Go to your site on Netlify → **Site configuration → Environment variables**
2. Click **Add a variable** for each:

| Key | Value |
|-----|-------|
| `SUPABASE_URL` | `https://xxxxx.supabase.co` |
| `SUPABASE_ANON_KEY` | your anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | your service role key |
| `NODE_ENV` | `production` |
| `TWILIO_ACCOUNT_SID` | *(optional)* |
| `TWILIO_AUTH_TOKEN` | *(optional)* |
| `TWILIO_PHONE_NUMBER` | *(optional)* |

### Step 4 — Update Frontend Config
Before final deploy, update `public/js/config.js` with your Supabase values, then:
```bash
git add .
git commit -m "Add Supabase config"
git push
```

### Step 5 — Trigger Redeploy
Netlify → **Deploys** → Click **Trigger deploy → Deploy site**

### Step 6 — Your App is Live! 🎉
Netlify gives you a URL like: `https://guardian-sos-abc123.netlify.app`

To use a custom domain: Netlify → **Domain management → Add custom domain**

---

## 📱 Twilio SMS Setup (Optional but Recommended)

1. Go to **[twilio.com](https://twilio.com)** → Sign up (free trial gives $15 credit)
2. Dashboard → **Get a trial phone number**
3. Copy your **Account SID** and **Auth Token** from the dashboard
4. Add all three to your `.env` and Netlify environment variables
5. **Important:** With a Twilio trial account, you can only send SMS to verified numbers.
   Go to Twilio → **Verified Caller IDs** → add your test contacts' numbers.
6. For production, upgrade your Twilio account (~$1/month for a number + $0.0075 per SMS)

---

## 🗄️ How to View Database Records

### Via Supabase Dashboard:
- **Table Editor** → Click any table → See all rows
- **Authentication → Users** → See all registered users

### Via SQL Editor (powerful queries):
```sql
-- All users with their alert count
SELECT p.full_name, p.phone, p.role, COUNT(s.id) as alert_count
FROM profiles p
LEFT JOIN sos_alerts s ON s.user_id = p.id
GROUP BY p.id, p.full_name, p.phone, p.role;

-- All active alerts with user info
SELECT s.*, p.full_name, p.phone, p.blood_type
FROM sos_alerts s
JOIN profiles p ON p.id = s.user_id
WHERE s.status = 'active';

-- Notification history
SELECT n.*, s.emergency_type
FROM alert_notifications n
JOIN sos_alerts s ON s.id = n.alert_id
ORDER BY n.sent_at DESC;
```

### Via Admin Panel in the App:
- Login at `/admin` with your admin credentials
- **📊 Dashboard** → Stats + emergency type chart
- **🗺️ Live Map** → See all active SOS on Leaflet map with real GPS
- **👥 Users** → Full table, search, view/edit/delete any user
- **🚨 All Alerts** → Every SOS, filter by status, resolve/cancel

---

## 🔧 Troubleshooting

| Problem | Solution |
|---------|----------|
| Netlify function returns 502 | Check environment variables are set in Netlify |
| Login works locally but not on Netlify | Make sure `config.js` has correct Supabase URL |
| Map doesn't show markers | Alerts need GPS data — allow location on phone |
| SMS not sending | Check Twilio credentials in env vars; verify recipient numbers in trial mode |
| `Cannot find module` | Run `npm install` |
| Tables missing | Re-run `supabase_schema.sql` in Supabase SQL Editor |
| Admin redirects to dashboard | Run the SQL INSERT for admin profile with `role='admin'` |
