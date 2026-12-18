# Salads *by* Selva — Cloud Kitchen & Meal Subscription Platform

> **"Eat Well • Live Better"** — A full-stack, multi-role cloud kitchen & meal-subscription web platform built for **Salads *by* Selva**, a home-based healthy food brand by Selva Priya.

![Live Demo](https://img.shields.io/badge/Live%20App-salads--by--selva--web.vercel.app-2C4A3B?style=flat-square)
![API](https://img.shields.io/badge/API-Render%20Cloud-2C4A3B?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-React%2019%20%7C%20TypeScript%20%7C%20Express%20%7C%20Supabase-C07C92?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-10%20Unit%20%2B%2072%20E2E%20Passing-2C4A3B?style=flat-square)

**Live App:** https://salads-by-selva-web.vercel.app  
**API Health:** https://salads-by-selva-api.onrender.com/api/health

---

## Overview

**Salads *by* Selva** scales a home-based healthy food brand from manual WhatsApp orders into a cohesive, production-ready platform featuring three role-isolated portals sharing one bespoke brand identity (Warm Cream `#F8F1E4`, Deep Forest `#2C4A3B`, Dusty Rose `#C07C92`, and Warm Forest Dark Mode):

1. **Public Storefront & Customer Portal** (`/`, `/menu`, `/products/:slug`, `/app/customer/*`)
   - Cinematic shared-element (`layoutId`) brand intro, founder story, SEO structured data (`FoodEstablishment` + `Product` JSON-LD), and compliance legal pages (Privacy, Terms, Refund Policy).
   - Dynamic **Regular & Large** bowl/drink size selector, persistent cart drawer, saved multi-address book, pincode serviceability check, live delivery-slot capacity check, promo coupons, 5% GST breakdown, Owner GPay QR + UTR/screenshot upload, live order tracker, printable GST invoices, verified post-delivery reviews, wishlist, support tickets, and flexible Weekly/Monthly/Family/Team meal plans with automatic pause/skip proration credits.
2. **Chef Kitchen Operations Portal** (`/app/chef/*`, mobile-first one-handed UX)
   - Dynamic Category & Menu management with **Regular + optional Large** pricing, direct photo upload to **Supabase Storage** (zero third-party image CDN needed), and bulk CSV import.
   - Ingredient-linked **Recipe Builder**, **Inventory & Stock Ledger** (purchases, kitchen waste by reason, perishable expiry alerts), **Printable Kitchen Prep Sheet** (aggregated by Item × Size), **Auto Shopping List Generator** (nightly cron comparing tomorrow's orders + subscriptions vs. current stock), Delivery Slot Capacity caps, GPay proof verification, and Kitchen Settings + QR uploader.
3. **Admin Business Console** (`/app/admin/*`)
   - Live on-the-fly **Analytics** (Recharts daily revenue, top Regular/Large bowls, customer retention %, net profit vs. purchases/waste, coupon ROI), **Users & RBAC**, Orders & UPI Refunds, Coupons, Support Tickets, and immutable **Audit Logs**.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Framer Motion, TanStack Query, Zustand, Recharts, Lucide Icons
- **Backend**: Node.js, Express, Zod validation, `node-cron`, Helmet, `express-rate-limit`, Multer
- **Database, Auth & Storage**: **Supabase** (PostgreSQL 17 with Row-Level Security on all 22 tables, ACID PL/pgSQL RPCs, Email/Password + Google OAuth + Phone OTP Auth, Supabase Storage buckets)
- **Testing & CI**: Node built-in test runner (`node --test`), GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml))

---

## Engineering Highlights

- **Race-Free Atomic Inventory Deduction**: Orders call a PostgreSQL `SECURITY DEFINER` RPC (`rpc_deduct_inventory_for_order`) that locks required `inventory` rows in deterministic UUID order (`ORDER BY inventory_id FOR UPDATE`), scales ingredient quantities accurately across Regular & Large portions, prevents overselling, records ledger entries, and triggers low-stock alerts atomically — with automatic stock restoration on cancellation.
- **Defense-in-Depth Multi-Role Security**: Enforced across 3 independent layers (React route guards, Express RBAC middleware, and PostgreSQL RLS policies using private-schema role helpers that never trust client-editable JWT `user_metadata`). Verified by a 72-case cross-role & IDOR E2E audit.
- **Subscription Billing & Proration Engine**: Pure, unit-tested engine handling plan quotes, 6:00 PM skip-day cutoffs with per-delivery credits, automatic end-date extension on pause/resume, and prorated cancellation refunds.
- **Multi-Kitchen & Delivery-Partner Extensible**: `kitchen_id` on operational tables and `delivery_partners` stub allow scaling into a multi-kitchen SaaS without schema rewrites.

---

## Project Structure

```text
├── .github/workflows/ci.yml        # Automated backend tests + frontend build
├── render.yaml                     # One-click Render API deployment spec
├── supabase/
│   ├── migrations/                 # 0001 schema, 0002 RLS + Storage, 0003 atomic RPCs
│   └── seed.sql                    # Categories, Regular/Large dishes, inventory, recipes, coupons
├── server/                         # Express REST API, domain services, cron jobs, unit/API tests
└── client/                         # React + TypeScript + Vite SPA + Vercel config
```

---

## Local Setup

See [SETUP_GUIDE.md](SETUP_GUIDE.md) for full Supabase, Google OAuth, and environment setup instructions.

```bash
# 1. Backend API (port 5000)
cd server
cp .env.example .env
npm install
npm test
npm run dev

# 2. Frontend (port 5173)
cd client
cp .env.example .env
npm install
npm run dev
```

---

*Crafted by Shweta*
