# CampusOs 🌲

A classroom organizer for students and faculty — notes, tasks, schedules and
classes in one deep-green, white-and-sage app.

Built with **Expo (React Native) + NativeWind (Tailwind) + lucide icons**,
styled after the CampusOs design mockups. Runs on **Android, iOS and the
browser** from a single codebase.

> **Data is local for now.** Every screen reads and writes through the
> `src/services/*` layer (AsyncStorage on device). When the backend arrives,
> only `src/services/storage.js` + the service internals need to swap to API
> calls — no screen changes. See [Plugging in the backend](#plugging-in-the-backend).

---

## Quick start

```bash
cd CampusOs
npm install
npm start          # Expo dev server → press a / i / w
```

| Command | What it does |
| --- | --- |
| `npm start` | Dev server (scan QR with Expo Go, or press `w` for web) |
| `npm run web` | Web dev server directly |
| `npm run android` / `npm run ios` | Native dev server |
| `npm test` | Logic test suite (87 assertions, no device needed) |
| `npm run test:e2e` | Browser E2E: boots the exported build and clicks through it (27 checks) |
| `npm run export:web` | Production web build → `dist/` (serve with any static server) |

The browser build renders inside a centered 430 px phone frame on desktop and
goes full-bleed on real phones.

---

## Demo accounts

Seeded automatically on first launch — tap a row on the login screen to fill
the credentials.

| Role | ID number | Password | Name |
| --- | --- | --- | --- |
| Student | `11-22-333` | `student123` | Juan Dela Cruz |
| Faculty | `FAC-001` | `faculty123` | Ms. Maria Corazon Adriano |

Seeded class join codes: **K7QF2M** (Fundamentals of Programming),
**R3TP9B** (Introduction to Computing), **W8DL4K** (Web Developing).

⚠️ Passwords use **demo-only hashing** (`src/utils/hash.js`, salted FNV-1a) so
the login flow can work with no backend. It is *not* secure — a real backend
must store salted hashes (bcrypt/argon2) server-side before any real account
exists.

---

## Feature checklist

### Auth (single system for both roles)
- [x] One login form for students and faculty — **ID number _or_ email + password**
- [x] Register tab with **Student / Faculty role selector**
- [x] Validation: required fields, email format, 8+ char password, password match
- [x] Duplicate ID number / duplicate email rejected with inline errors
- [x] **Remember me** (persists session) + session restore on app relaunch
- [x] Route guards: logged-out users always land on Login; role-restricted
      page (`ClassForm`) redirects students with a friendly toast
- [x] Friendly error copy for wrong password / unknown account

### Dashboard (Home)
- [x] `Hi {firstName}!` + page label + avatar with **notification dot** (due/late count)
- [x] **Notes card** — cream body, thick-outlined pill header, tap to edit inline
- [x] Class-grouped task cards with professor name and **computed due badges**:
      `3 days left` · `1 day left` · `Due today` · `4 days late`
- [x] Tap the checkbox to complete/uncomplete (toast confirmation)
- [x] **FAB → Class** (students: Join by code, faculty: Create class) **+ Note**
- [x] Skeleton loading state and friendly empty state

### Schedule (Calendar)
- [x] Month header with **‹ › month** navigation
- [x] **Mon–Sun color-coded week strip** + legend (class day / busy / weekend)
- [x] Small **‹ › week** arrows to reach other weeks
- [x] Tap a day → detail list (classes that meet + tasks due)
- [x] **FAB → Task + Note** (faculty can assign a task to one of their classes)

### Classroom
- [x] Class cards: outlined professor strip → big cream course name → room/term
- [x] Students: **Join class by code** (auto-uppercased, duplicate/unknown rejected)
- [x] Faculty: **Create class** with auto-generated 6-char join code + copy button
- [x] Empty state with contextual call-to-action per role

### Class detail
- [x] Announcements (faculty post, author deletes with confirm dialog)
- [x] Tasks with per-student completion: faculty see `done/total` + expandable
      roster showing exactly who completed each task
- [x] Students tick their own completion; faculty can delete their own posts
- [x] Student view shows **classmate count**; faculty see the full roster
- [x] Faculty: Post task + Edit class actions

### Profile
- [x] Avatar upload (expo-image-picker, gallery + remove option) in arched frame
- [x] Name, ID number, **role badge**, computed stats **Done / Due / Course**
- [x] Tagline strip; **Edit Profile** modal with validation (duplicate checks
      exclude your own account)

### Settings
- [x] Edit profile (jumps to Profile modal), **Change password** (verifies current)
- [x] **Light / dark theme toggle** — persisted, applied instantly app-wide
- [x] **Notifications toggle** — persisted; mutes the header notification dot
- [x] **Reset demo data** (confirm dialog → wipe + reseed → re-login)
- [x] **Logout** with confirmation (also in the drawer)

### Design system
- [x] Palette (from the original Campus OS app): primary `#1B4332`,
      darker `#2D6A4F`, cards `#FFFFFF`, canvas `#F1F7F2`, ink `#0F172A`,
      muted `#94A3B8`, tint `#B7E4C7`, weekends `#E6EFE8`
- [x] Rounded cards with **thick dark-outlined headers**, raised center Home tab
- [x] Poppins typeface, lucide icons, 150–250 ms transitions
- [x] **Neutral emblem watermark** (generic book + laurels, "EST. 1995") —
      *not* any official seal — plus the rounded-square **CS** logo
- [x] No dead buttons: every control navigates, saves, toasts or explains itself
- [x] Empty, loading (skeleton) and error states throughout
- [x] Accessibility labels/roles on every interactive element, focus-visible
      styles on web, safe-area aware

### Testing
- [x] `npm test` — **87 assertions** over the real service layer with an
      in-memory storage backend: seed idempotency, both demo logins, register
      duplicate rules, join/create class, faculty-task → student visibility,
      completion toggles + profile stats, due-badge copy, announcement delete
      rules, password change, settings, reset
- [x] `npm run test:e2e` — **27 browser checks** driving the exported web
      build headlessly (CDP, no puppeteer): fresh boot → demo login →
      dashboard badges → calendar strip → classroom → drawer → settings modal,
      with zero page errors allowed
- [x] Static check: all 49 files parse (JSX) and the import graph resolves

### Branding
- [x] Supplied **CS-leaf mark** processed into every icon spot
      (`scripts/make_icons.py` regenerates them from `~/Documents/icon1.png`):
      `assets/icon.png` (app icon), `assets/adaptive-icon.png` (Android
      foreground, safe-zone padded), `assets/favicon.png`, `assets/logo.png`
      (in-app: header, drawer, login) and `assets/splash.png`
      (deep-green plate)

---

## Project structure

```
CampusOs/
├── App.js                  # fonts, providers (Theme→Auth→Dialog), toast config
├── index.js                # registerRootComponent (+ gesture-handler)
├── app.json / babel.config.js / metro.config.js / tailwind.config.js
├── global.css              # tailwind + desktop phone frame
├── assets/                 # icon, splash, favicon
└── src/
    ├── components/
    │   ├── layout/         # Screen, ScreenHeader, Logo, Watermark, FAB
    │   ├── ui/             # Button, Input, ScreenModal, EmptyState, Skeleton, Checkbox
    │   ├── cards/          # NotesCard, TaskCard, ClassCard, StatCard, AnnouncementItem
    │   └── ClassFormFields.js
    ├── context/            # AuthContext, ThemeContext (light/dark tokens), DialogContext
    ├── hooks/              # useClassModals (join/create shared), useLoading
    ├── navigation/         # RootNavigator (guards), BottomTabs, DrawerContent
    ├── pages/              # Login, Dashboard, Schedule, Classroom, ClassDetail,
    │                       # ClassForm, Profile, Settings
    ├── services/           # storage · auth · classes · tasks · notes ·
    │                       # announcements · settings · seed
    ├── utils/              # dates (dueBadge) · validation · ids · hash · toast
    └── tests/run.js        # npm test
```

## Data model (local keys)

`users` · `classes` · `enrollments` · `tasks` · `completions` · `notes` ·
`announcements` · `session` · `settings` · `seeded`

---

## Plugging in the backend

1. Keep every screen importing from `src/services/*` (they already do).
2. Replace `src/services/storage.js` internals with `fetch` calls
   (`initStorage` → `GET /bootstrap`, `read` → query cache, `write` → `POST/PUT`).
   The `setBackend()` seam is exactly where a REST/GraphQL adapter plugs in.
3. Move password hashing server-side and delete `src/utils/hash.js` usage in
   `auth.js` (keep the demo path behind an env flag if you still want it).

Nothing else in the app needs to change.
