# HealthTrack — Personal Health Monitoring & Alert System

**Tagline:** *Your Health, Your Track, Your Care.*

HealthTrack is a full-stack personal health monitoring web application designed to help users record, monitor, analyze, and share their personal vital measurements through an interactive Light/Dark dashboard.

> **Awareness Notice:** HealthTrack is a personal wellness monitoring and awareness tool. It does not diagnose medical conditions or replace qualified healthcare professionals.

---

## Key Features

- **Authentication & Security:** Registration, Sign-In, Remember Me persistent sessions, Forgot Password flow, Password Change, per-user cryptographic password hashing (`scrypt` + random 16-byte salt), HMAC-signed session tokens, and strict server-side user-isolated queries.
- **Interactive Dashboard:** Personalized greeting, 5 vital summary cards (Heart Rate, Blood Pressure, Blood Sugar, Body Temperature, Weight) with previous-reading comparisons and trend indicators, quick actions, active alerts, and Chart.js previews.
- **Add / Edit Health Records:** Multi-vital measurement logging with strict numerical validation (rejecting negative/out-of-range inputs and invalid BP pairs), automatic dashboard/chart synchronization, and automatic smart threshold evaluation.
- **Health History:** Searchable, filterable (by measurement type and date range), sortable table with View modal, Edit mode, and Delete confirmation dialogs.
- **Trends & Analytics:** Five interactive Chart.js line graphs (Heart Rate, Blood Pressure two-series, Blood Sugar, Body Temperature, Weight) with `7 Days`, `30 Days`, `3 Months`, `6 Months`, and `All Time` filters, Light/Dark theme support, and helpful empty states.
- **Smart Alerts & Notifications:** Configurable reference ranges (`hr_min/max`, `sys_min/max`, `dia_min/max`, `sugar_min/max`, `temp_min/max`), severity categorization (`Normal`, `Attention Required`, `Warning`), top-bar Notification Bell with unread badge, mark-as-read, and clear-all controls.
- **Emergency Information:** Private emergency card with blood group, allergies, medications, medical notes, and one-tap `tel:` call button for emergency contacts.
- **Health Summary, PDF Export & Caregiver Sharing:** Downloadable multi-page PDF health report (`jsPDF` + `jspdf-autotable` + embedded Chart.js trend snapshots) and explicit-consent Caregiver Sharing controls (granular permissions, enable/disable, and revoke access).
- **Complete Light & Dark Mode:** Instant whole-app theme switching persisted via `localStorage` (`healthtrack_theme`) and synchronized across the top bar and Settings page.

---

## Technology Stack & Architecture

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Chart.js, Lucide Icons, jsPDF
- **Backend:** Node.js + Express (`server.ts`)
- **Database:** SQLite (`node:sqlite` / `data/healthtrack.db`) with 7 relational tables:
  1. `users`
  2. `user_profiles`
  3. `health_records`
  4. `emergency_info`
  5. `notifications`
  6. `caregiver_details`
  7. `sharing_permissions`

---

## Running Locally

### Prerequisites
- Node.js 22+ (`node:sqlite` built-in)
- npm or bun

### Setup & Run
1. Install dependencies:
   ```bash
   npm install
   ```
2. (Optional) Configure environment variables by copying `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Start the full-stack server (Express API + Vite frontend on port `3000`):
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

The SQLite database (`data/healthtrack.db`) and all 7 relational tables are created automatically on first startup.

---

## Demo Account & Testing Each Module

1. **Authentication:** Open the app and click **Try Demo Account (Riya Yadav)** (`riya.yadav@healthtrack.local` / `HealthTrack@2026`), or switch to **Create Account** to register a brand-new user starting from a clean empty state.
2. **Theme Switching:** Click the **Light / Dark** toggle in the top navigation bar (or in Settings -> Appearance) and reload the browser to confirm persistence.
3. **Add Record & Smart Alerts:** Navigate to **Add Health Record**, enter a heart rate above `100` BPM (e.g., `115`), and save. Verify the Notification Bell unread count increases and the alert appears in **Smart Alerts**.
4. **Health History:** Open **Health History**, test search, type filter, date filter, View modal, Edit, and Delete confirmation.
5. **Trends & Analytics:** Open **Trends & Analytics** and toggle `7 Days` / `30 Days` / `3 Months` / `6 Months` to inspect all 5 Chart.js charts.
6. **PDF Report & Caregiver Sharing:** Open **Summary & Sharing**, click **Download Report (PDF)** to download your report, and test adding, toggling, and revoking a caregiver with explicit consent.
7. **Emergency & Profile:** Update emergency contact details in **Emergency Information** and upload a profile photo or change your password in **My Profile**.
