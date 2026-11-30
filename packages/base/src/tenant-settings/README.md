# Tenant settings (LND-PLT-003)

Branding and formatting for the tenant, read from the versioned `tenant_settings` table (one WhiteBank row is seeded).

## Settings
`version`, `productName`, `logoUrl` (nullable), `theme` (`primary`, `accent`, `accentInk`, `sidebar`, `ring`, hex colours), `locale` (BCP 47, formats numbers and dates only; UI text stays English), `currency` (ISO 4217, shown before the amount), `dateStyle` (`short`, `medium`, `long`) and `timeZone` (IANA). No secrets, ever. The highest `version` with `active = true` is served.

## Route
`GET /tenant-config` needs a token (any of the four roles; ADR-003 R1 keeps only `GET /health` and sign-in open):

```bash
TOKEN=$(curl -s -X POST localhost:3000/auth/login -H 'content-type: application/json' \
  -d '{"username":"paolo","password":"<demo password>"}' | jq -r .token)
curl -s localhost:3000/tenant-config -H "authorization: Bearer $TOKEN"
```

Verified by the supertest suite `apps/api/src/tenant-settings/tenant-settings.spec.ts` (same calls, in process).

## Validator
`validateTenantSettings` and `resolveTenantSettings` in `packages/core/src/theme.ts` check hex colours, a known currency, a known locale and time zone, and 4.5:1 contrast for white on `primary`, `accentInk` on `#f5f5f9` and `#ffffff`, and `#ececf2` on `sidebar`. A failing or missing record is served as `DEFAULT_TENANT_SETTINGS`; the failed check names (never the values) are logged.

## Limits
- `formatMoney` (`packages/core/src/format.ts`) groups by three digits only; no lakh grouping.
- There is no editor or maker-checker: a change is a new seeded row with a higher version.
- The sign-in page has no token, so it uses the built-in default theme.
