# list-pagination Specification

## Purpose
Long lists are read a page at a time: nine API list routes take optional `limit` and `offset` and state their total in `X-Total-Count` while bodies stay as they were, and the staff console shows a shared pager with the page held in the address. Short lists stay whole. Groundwork for LND-NFR-002 and LND-NFR-004, which stay Partial and Deferred.
## Requirements
### Requirement: Paged lists accept optional limit and offset
The API SHALL accept the optional query parameters `limit` (an integer from 1 to 100) and `offset` (an integer of 0 or more) on `GET /applications`, `GET /queues/referral`, `GET /queues/approval`, `GET /queues/booking-failed`, `GET /queues/compliance`, `GET /consent-records`, `GET /collections/queue`, `GET /rulesets/change-log` and `GET /dev/booked-loans`, and SHALL return that window of the list in its existing order. A value outside the range (`offset` up to 9007199254740991), or not an integer, SHALL be answered 422 `application/problem+json` naming the field. The order SHALL be stable: rows with an equal sort value are ordered by their id, so walking every page returns each row once. With neither parameter the answer SHALL be what it was before this change: an array stays an array, and an object-bodied answer keeps its fields.

#### Scenario: AC-S14A-01 no parameters leaves the body unchanged
- **GIVEN** 30 applications visible to the loan officer
- **WHEN** the loan officer requests `GET /applications` with no paging parameters
- **THEN** the body is an array of all 30, in the same order and shape as before this change

#### Scenario: AC-S14A-02 a window of the same ordered list
- **GIVEN** 30 applications, several with the same creation time
- **WHEN** the pages `limit=10&offset=0`, `offset=10` and `offset=20` are requested
- **THEN** the three answers hold 30 different rows, in the order of the unpaged list

#### Scenario: AC-S14A-03 invalid values are refused
- **WHEN** a paged route is requested with `limit=0`, `limit=101`, `limit=2.5`, `limit=abc`, `offset=-1` or `offset=abc`
- **THEN** the answer is 422 problem+json with the field named in `errors`
- **WHEN** it is requested with `limit=1`, `limit=100` or `offset=0`
- **THEN** the answer is 200

#### Scenario: AC-S14A-04 an offset past the end is an empty page
- **GIVEN** 30 rows
- **WHEN** a paged route is requested with `offset=500`
- **THEN** the answer is 200 with an empty list and `X-Total-Count` 30

#### Scenario: AC-S14A-09 queue order holds across pages
- **GIVEN** 12 referred cases, three of them referred at the same moment
- **WHEN** the referral queue is read page by page
- **THEN** it is oldest-referred first, and the three tied cases always appear in the same order; the approval queue is newest-updated first in the same way

#### Scenario: AC-S14A-25 the change log can be read newest first
- **GIVEN** a rule-set change log of 30 entries
- **WHEN** `GET /rulesets/change-log` is requested with no parameters
- **THEN** the entries are oldest first, as before
- **WHEN** it is requested with `order=desc&limit=10`
- **THEN** the 10 newest entries are returned, newest first; any other `order` value is 422 naming `order`

### Requirement: Paged lists state their total in a header
Every answer of a paged route, with or without paging parameters, SHALL carry `X-Total-Count`: the number of rows the caller may see after the role's visibility and the request's filters, not the size of the window. For the object-bodied lists the body keeps its own fields, and the consent records body `total` SHALL equal the header. The proxy the console uses SHALL pass the header through unchanged, and SHALL forward the `limit`, `offset` and `status` query parameters.

#### Scenario: AC-S14A-01 the header counts what the caller may see
- **GIVEN** 30 applications, of which an approver may see 8
- **WHEN** the approver requests `GET /applications?limit=5`
- **THEN** the body holds 5 rows and `X-Total-Count` is 8

#### Scenario: AC-S14A-05 filters narrow the total
- **GIVEN** consent records of which 3 are revoked
- **WHEN** Compliance requests `GET /consent-records?status=revoked&limit=2`
- **THEN** the body holds 2 records and `X-Total-Count` is 3; the collections queue narrowed by `bucket` counts the same way

#### Scenario: AC-S14A-10 the proxy forwards the header and the query
- **GIVEN** the API answers with `X-Total-Count: 130`
- **WHEN** the console calls `/api/bff/applications?limit=25&offset=25`
- **THEN** the API receives the same query string and the browser receives `X-Total-Count: 130`
- **AND** a route that is not on the allow-list is still refused with 404

### Requirement: The applications list can be filtered by status
`GET /applications` SHALL accept an optional `status`, one of the known application statuses, and SHALL return only applications in it, in addition to the caller's visibility and to any paging. An unknown status SHALL be answered 422 naming `status`.

#### Scenario: AC-S14A-06 status narrows the list and its total
- **GIVEN** applications in several statuses, 12 of them "Booked"
- **WHEN** the loan operations user requests `GET /applications?status=Booked&limit=5&offset=10`
- **THEN** the body holds the last 2 Booked applications and `X-Total-Count` is 12

#### Scenario: AC-S14A-06 an unknown status is refused
- **WHEN** `GET /applications?status=Archived` is requested
- **THEN** the answer is 422 problem+json naming `status`

### Requirement: Consent records can be paged past the 200-row cap
`GET /consent-records` with no paging parameters SHALL keep answering at most 200 rows with the body `total`. With `limit` and `offset` it SHALL page the whole filtered set, including rows beyond the first 200.

#### Scenario: AC-S14A-07 paging reaches past 200
- **GIVEN** 230 consent records
- **WHEN** Compliance requests `GET /consent-records` with no parameters
- **THEN** 200 records and a `total` of 230 are returned
- **WHEN** Compliance requests `limit=100&offset=200`
- **THEN** 30 records are returned, and the body `total` and `X-Total-Count` are both 230

### Requirement: Paging does not change who may read a list
The paging and status parameters SHALL NOT change which roles may call a route or which rows a role may see.

#### Scenario: AC-S14A-08 access is the same with paging parameters
- **WHEN** a role that may not read a paged route requests it with `limit=1`
- **THEN** the answer is 403, and without a token it is 401
- **AND** a role with narrower visibility never receives a row outside it, on any page

### Requirement: The console shows long lists a page at a time
Each paged console list SHALL request one page, show the rows, and show a pager: Previous and Next buttons, "Page n of m", and a "Rows per page" select of 10, 25, 50 and 100 with 25 the default. When the rows fit on one page the pager SHALL show no Previous or Next, and with fewer rows than the smallest page size (10) only the count line; with more rows than that it SHALL keep the rows-per-page select, so a larger size can be undone. With no rows it SHALL show nothing and the screen's empty state stays. The page and size SHALL be kept in the address (`page`, `size`, with a name prefix when a screen has two lists), so a reload or the browser's Back button returns to the same page. An invalid or out-of-range page SHALL fall back to the nearest valid page. Changing a filter or the page size SHALL return the list to page 1. After a change in the data a page that no longer exists SHALL give way to the last page. The pager SHALL be keyboard operable, SHALL name its list in a `nav` landmark, SHALL announce the position in a polite live region, and every control SHALL be at least 44 px tall and usable at phone width with no horizontal scroll.

#### Scenario: AC-S14A-16 the applications list pages
- **GIVEN** 130 applications and the default page size
- **WHEN** the loan officer opens Applications
- **THEN** 25 rows, "Showing 1 to 25 of 130" and "Page 1 of 6" are shown, Previous is disabled
- **WHEN** they select Next
- **THEN** the next 25 rows show, the address holds `page=2`, and "Page 2 of 6" is announced

#### Scenario: AC-S14A-13 one page and no rows
- **GIVEN** a list of 7 rows
- **THEN** the pager shows "Showing 1 to 7 of 7" and no buttons
- **GIVEN** a list with no rows
- **THEN** the screen shows its own empty state and no pager

#### Scenario: AC-S14A-14 keyboard and labels
- **WHEN** a user tabs through the pager
- **THEN** focus reaches Rows per page, Previous page and Next page in order, each shows the focus ring, and Enter or Space operates the buttons

#### Scenario: AC-S14A-15 the address holds the page
- **GIVEN** the address `?page=3&size=10`
- **WHEN** the screen opens
- **THEN** it shows page 3 at 10 rows a page
- **WHEN** the address says `page=99` and there are 4 pages, or `page=abc`
- **THEN** the screen shows page 4, or page 1, and the address is corrected

#### Scenario: AC-S14A-19 a filter returns to page 1
- **GIVEN** Compliance on page 3 of the consent records
- **WHEN** they filter by status "revoked", or clear the filters, or change the page size
- **THEN** the list shows page 1

#### Scenario: AC-S14A-19 a vanished page gives way to the last
- **GIVEN** a user on page 6 of 6 when the data shrinks to 4 pages
- **WHEN** the list refreshes
- **THEN** it shows page 4

#### Scenario: AC-S14A-17 the queues page
- **GIVEN** more than 25 rows in the referral, approval, Booking failed and Compliance queues, the collections queue and the rule-set change log
- **WHEN** each screen opens as a role that can see it
- **THEN** it shows 25 rows and the pager, and the empty and one-row states are unchanged

### Requirement: The booking queue pages each status group on its own
The booking queue SHALL keep its three groups (Ready to prepare, Waiting for approval, Booked) and SHALL page each group on its own, with the group's count taken from the total of its status request, so a group is never cut short by another group's rows.

#### Scenario: AC-S14A-18 groups page independently
- **GIVEN** 40 accepted offers, 3 bookings waiting for approval and 60 booked loans
- **WHEN** loan operations open the booking queue
- **THEN** the groups show 40, 3 and 60 as their counts, 25 rows in the first and last, and a pager on each of those two
- **WHEN** they move the Booked group to page 2
- **THEN** that group shows rows 26 to 50 and the other groups stay as they were

#### Scenario: AC-S14A-20 an action refreshes the visible pages
- **GIVEN** the booking queue on page 2 of the Booked group
- **WHEN** an action changes an application's status
- **THEN** every visible group reloads its current page and its count

### Requirement: Short lists stay unpaged
The routes for products, applicants, override reasons, the approvers, the rule-set versions, one case's history, consents, documents and decision, the reports and the booking reconciliation report SHALL accept no paging parameters and SHALL answer as before, and the screens that show them SHALL show every row.

#### Scenario: AC-S14A-24 the short lists are unchanged
- **WHEN** one of those routes is requested with `limit=1`
- **THEN** the parameter is ignored, the answer is the whole list, and no `X-Total-Count` is sent

### Requirement: Many applications can be created for a walkthrough without a seeder
A walkthrough script SHALL create a requested number of applications through the public API as the loan officer, so paging can be shown. Because the API allows one open application per applicant and product, the script SHALL withdraw each application it creates (through the API) so the next can be made, unless told to keep the last ones open. It SHALL refuse to run against an API address that is not local unless told to, and it SHALL NOT write to the database itself or add seed data to any environment.

#### Scenario: AC-S14A-21 the script creates applications through the API
- **WHEN** the script runs with a count of 60 against a local API
- **THEN** 60 applications are created by `POST /applications` as the loan officer, and the script reports how many succeeded and failed

#### Scenario: AC-S14A-21 a remote address is refused
- **WHEN** the script runs against a non-local API address without `--allow-remote`
- **THEN** it exits with an error and creates nothing

### Requirement: Existing behaviour does not change
The F1, F2 and F6 flows and every existing acceptance suite SHALL behave exactly as before. A console that receives no `X-Total-Count` SHALL treat the answer as one page holding every row it received.

#### Scenario: AC-S14A-12 a reply with no header is one page
- **GIVEN** a reply with 7 rows and no `X-Total-Count`
- **WHEN** the console reads it as a page
- **THEN** the total is 7 and the pager shows only the count line

#### Scenario: AC-S14A-20 existing screens work without the header
- **GIVEN** the existing component tests, which mock the API without the header
- **WHEN** they run, apart from the one booking-queue test that counts reads of the queue
- **THEN** they pass

