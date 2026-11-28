# Tenant branding and localisation (LND-PLT-003, partial)

Priority: Must = required for this slice; Should = cut first if time runs short.

Slice: S2 (wave 1). Source: PRD LND-PLT-003 ("tenant branding and localisation (language, currency, date formats) inherited from WhiteBank app theming") and LND-NFR-007 (bank-specific settings and branding live in configuration, never in bank-specific code). Decided by the product owner on 2026-11-29: in scope for the MVP, not deferred.
Keys as in f1-auto-approve.md. S/I/U = success / invalid input / unauthorized test required. All data synthetic.

## What is in and out
In: one tenant (WhiteBank) whose product name, logo, theme colours, locale, currency and date format come from versioned configuration, served by the API and applied by the UI, with a safe fallback.
Out (deferred, listed in the design notes): language translation of UI text (locale drives number and date formatting only; text stays English), per-tenant fonts, an editor or maker-checker approval for tenant settings (no admin console in the MVP; changes are seeded rows), multi-tenant selection at runtime (one tenant in phase 1, a tenant id is already on every record).

## Configuration
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-PLT-01 | A versioned tenant settings record is seeded for WhiteBank: product name, optional logo, the theme colours a tenant may override, locale (en-PH), currency (PHP), date format and time zone (Asia/Manila). The latest active version is the one served. | LND-PLT-003, LND-NFR-007 | S | Must |
| AC-PLT-02 | `GET /tenant-config` returns the active settings to every signed-in role (it is not open: ADR-003 R1 allows only `GET /health` and sign-in to be open, and amending it is an optional, separate decision). It returns branding and formatting only: no secrets, credentials, user data or provider settings. | LND-PLT-003, ADR-003 R1 | S, U | Must |
| AC-PLT-03 | An invalid record (a colour that is not a colour, an unknown currency or locale, a text and background pair below 4.5:1 contrast) is rejected when it is read; the API serves the default theme and logs the reason without the values. | LND-PLT-003, WCAG 2.2 AA | S, I | Should |

## Branding in the UI
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-PLT-04 | The staff console reads the tenant settings on the server and applies the theme colours as CSS variables before the first paint of every signed-in page (no flash of the default theme; the sign-in page, which has no token, uses the built-in default theme); the components read tokens, not fixed colours. | LND-PLT-003 | S, UI test | Must |
| AC-PLT-05 | Changing the settings values (for example a different accent colour and product name) changes the shell, the page titles and the case screens of a signed-in user without any code change; a test renders two different tenants and compares. | LND-PLT-003, LND-NFR-007 | S | Must |
| AC-PLT-06 | When the tenant settings cannot be fetched or fail validation, the console falls back to the built-in default theme and keeps working; it never shows a blank or broken page. | LND-PLT-003 | S, I | Should |

## Localisation of formats
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-PLT-07 | Money is formatted from the tenant currency and locale (symbol or code, grouping and decimal separators) and stays an exact decimal string: no number is parsed as a float to format it. PHP with en-PH reproduces today's output exactly. | LND-PLT-003, ADR-001 | S, I | Must |
| AC-PLT-08 | Dates and times are formatted from the tenant locale, date format and time zone; the age and business dates computed by the API still use the tenant time zone (Asia/Manila). | LND-PLT-003 | S | Must |
| AC-PLT-09 | Every place the UI shows an amount, a rate or a date uses the shared formatters; a unit test fails if a component formats money or dates itself (no hard-coded "PHP" or locale in components). | LND-NFR-007 | S | Should |
