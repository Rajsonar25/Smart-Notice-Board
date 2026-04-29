# Smart Notice Board with Fire Alert System

Monorepo for:
- `admin-web` (Unified Next.js full-stack app: admin UI + API routes + display pages)
- `esp32-agent` (MicroPython ESP32 sensor agent)

## Quick Start

### 1) Admin Web (Unified App)
```bash
cd admin-web
npm install
npm run dev
```
Admin URL: `http://localhost:3000`
Display URL: `http://localhost:3000/display`

### 2) ESP32 Agent
If you want Arduino IDE, use [arduino-esp32/SmartNoticeBoardESP32.ino](arduino-esp32/SmartNoticeBoardESP32.ino).

If you want MicroPython, use [esp32-agent/main.py](esp32-agent/main.py).

For Arduino IDE setup, start with [arduino-esp32/README.md](arduino-esp32/README.md).

## Notes
- Use `.env.local` for real local values.
- Keep `.env.example` checked in with empty placeholder values only.
- This is scaffold-only baseline; full features will be implemented phase by phase.

## Supabase Admin Bootstrap
1. Run migration SQL files from `admin-web/supabase/migrations` in order.
2. Create your user in Supabase Authentication (email/password).
3. Run `admin-web/supabase/migrations/002_seed_admin_profile.sql` and replace the email in that file first.
4. Restart `admin-web`, then sign in.

### Faster Local Bootstrap (Recommended)
From `admin-web` run:

```bash
npm run create-admin -- teacher@school.edu StrongPass123! "School Admin" admin
```

This command will:
- Create the Supabase auth user if it does not exist
- Update password if the user already exists
- Upsert the `profiles` row with the selected role
