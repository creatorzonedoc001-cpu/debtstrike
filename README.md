# DebtStrike

Your budget, plus a one-tap plan to strike out your debt. The app suggests, you decide.

- Normal budgeting per week, 2 weeks or month, in any currency
- Accounts with safety levels, minimum allowed payments and arrears ("fell behind")
- Attack Mode (Help / Attack / Extreme): snowball plan, "pay this week" list, smart suggestions, freedom timeline
- Data stays on the device (backup/restore). Cloud login and sync come next.

DebtStrike is a budgeting and planning tool, not financial advice.

## Develop
```
npm install
npm run dev
```
Pushing to `main` builds and publishes the site with GitHub Pages (see `.github/workflows/deploy.yml`).
Private test data (`src/seed.local.json`) is git-ignored and never part of the public build.
