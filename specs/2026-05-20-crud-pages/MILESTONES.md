# Milestones: Companies & Keywords CRUD Pages with Toolbar Navigation

Free-form implementation log. Record meaningful phase changes, successful milestones, failed attempts, setbacks, fixes, validation notes, and decisions. Use third-level headings with timestamps down to seconds, for example `### 2026-05-13 14:16:36 - Short milestone title`. No strict schema is required.


### 2026-05-20 09:26:57 - Milestone

PRODUCT.md and TECH.md drafted. Spec defines two CRUD pages (Companies, Keywords) with toolbar navigation, dialog-based mutations, searchable location selector with map-based creation sub-dialog, and i18n string extraction. Tech spec proposes Leaflet for map, native `<dialog>`, simple tab state routing, and a minimal i18n store. Ready for user review before implementation.

### 2026-05-20 09:33:39 - Milestone

Implementation complete. Created 8 files in `apps/frontend/src/`:
- `lib/i18n/en.ts` + `lib/i18n/index.ts` — i18n string extraction with `t()` helper
- `components/Toolbar.svelte` — tab navigation (Companies / Keywords)
- `components/Dialog.svelte` — reusable native `<dialog>` modal shell
- `components/CompanyForm.svelte` — create/edit form with multi-URL repeater
- `components/CompaniesPage.svelte` — table + create/edit/delete dialogs
- `components/KeywordForm.svelte` — create/edit form with company selector + location selector
- `components/KeywordsPage.svelte` — table + create/edit/delete dialogs
- `components/LocationSelect.svelte` — searchable dropdown with "create new" option
- `components/LocationDialog.svelte` — name + Leaflet map picker sub-dialog
- Rewrote `App.svelte` as toolbar+page router shell

Style: strict professional, border-radius: 1px, uppercase labels, muted colors, sharp dialogs. All strings from `en.ts`. Frontend builds successfully with `nx build frontend`.

### 2026-05-20 09:48:53 - Milestone

Migrated entire frontend to shadcn-svelte style UI with Tailwind CSS v4. Changes:
1. Added `tailwindcss`, `@tailwindcss/vite`, `bits-ui`, `clsx`, `tailwind-merge`, `tailwind-variants`, `lucide-svelte` dependencies.
2. Created `app.css` with Tailwind v4 `@theme` tokens — strict professional palette, `--radius: 2px`.
3. Created reusable UI primitives in `lib/ui/`: `Button.svelte`, `Input.svelte`, `Label.svelte`, `Dialog.svelte` following shadcn patterns with `cn()` utility.
4. Rewrote all page/form components to use Tailwind utility classes + UI primitives. Removed all `<style>` blocks.
5. Fixed the 500 error — root cause was missing DB migrations. Ran `bun run packages/db/src/migrate.ts` to create tables. Verified CRUD operations return 201/200 via curl.
6. Build passes cleanly with `nx build frontend`.
