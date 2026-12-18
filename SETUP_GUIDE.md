# Salads *by* Selva — Quick Setup & Go-Live Guide

## 1. Supabase Project Setup (Replaces MongoDB & Cloudinary)
1. Open your **Supabase Dashboard** → **SQL Editor**.
2. Run these 4 SQL files **in exact order**:
   1. `supabase/migrations/0001_initial_schema.sql` — creates all 22 tables, FK indexes, composite indexes, and `handle_new_user()` trigger.
   2. `supabase/migrations/0002_rls_and_storage.sql` — enables Row-Level Security on every table, creates private role helpers, and creates 3 Storage buckets (`menu-images`, `brand-assets`, `payment-proofs`).
   3. `supabase/migrations/0003_atomic_rpcs.sql` — installs ACID atomic inventory deduction (`rpc_deduct_inventory_for_order`) and restore (`rpc_restore_inventory_for_order`) functions.
   4. `supabase/seed.sql` — seeds Madipakkam kitchen settings, delivery slots, real menu categories & dishes (Regular + Large pricing), inventory, ingredient-linked recipes, and launch coupons (`FRESH10`, `MADIPAKKAM50`).

## 2. Google OAuth Setup (Using Your OAuth Credentials)
1. In **Supabase Dashboard** → **Authentication** → **Providers** → **Google**:
   - Enable Google provider and paste your **Google Client ID** and **Google Client Secret**.
   - Copy the Supabase Callback URL shown there (e.g., `https://<project-ref>.supabase.co/auth/v1/callback`) into your Google Cloud Console Authorized Redirect URIs.
2. In **Supabase Dashboard** → **Authentication** → **URL Configuration**:
   - Set **Site URL** to `http://localhost:5173` (or your Vercel URL in prod).
   - Add `http://localhost:5173/auth/callback` to **Redirect URLs**.

## 3. Environment Files
1. Copy `server/.env.example` → `server/.env` and fill:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (publishable key)
   - `SUPABASE_SERVICE_ROLE_KEY` (secret — server only, NEVER put in `client/.env`)
2. Copy `client/.env.example` → `client/.env` and fill:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`

## 4. Promote Your Owner Account to ADMIN / CHEF
Sign up or sign in with Google once, then run this in Supabase SQL Editor:
```sql
update public.profiles
set role = 'ADMIN'
where email = 'your-owner-email@gmail.com';
```
*(ADMIN users can access both `/app/admin/*` and `/app/chef/*`, and can assign `CHEF` roles to kitchen staff directly in **Admin → Users & RBAC**.)*

## 5. Run Locally
```powershell
# Terminal 1 — Backend API (port 5000)
cd E:\salad\server
npm run dev

# Terminal 2 — Frontend App (port 5173)
cd E:\salad\client
npm run dev
```

## 6. Run Tests & Production Build
```powershell
cd E:\salad\server; npm test
cd E:\salad\client; npm run build
```
