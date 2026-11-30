## MODIFIED Requirements

### Requirement: The loan officer works referred cases from a queue
The staff UI SHALL give the loan officer a referral queue listing each referred case with applicant, amount over tenor, primary trigger, a status chip and the time since referral, and SHALL show the referral SLA target of one business day with the elapsed time on the case as information only (LND-WF-002, LND-WF-003, Partial: no breach alerts). The elapsed time on the queue and on the case SHALL be business time from the tenant holiday calendar, by the same function. The case timer SHALL also show the due date and time and name the days it did not count (weekends and holidays, for example "Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)") with the "Simulated calendar" label, and past the due time it SHALL say so in words, with no alert, block or status change. When the calendar cannot be loaded the queue and the case SHALL show the clock time as before, with no alert (LND-PLT-005). The queue SHALL name RF_INCOME_MISMATCH in words ("Income does not match the payslip") when it is a case's trigger.

#### Scenario: AC-F2-04 the referral queue lists Joel's case
- **GIVEN** Joel's application is Referred
- **WHEN** a loan officer opens the referral queue
- **THEN** the row shows Joel Reyes, PHP 200,000.00 over 36 months, RF_THIN_FILE, the Referred chip and the time since referral

#### Scenario: AC-F2-22 the SLA is informational
- **GIVEN** a case referred more than one business day ago
- **WHEN** a loan officer opens it
- **THEN** the case shows the target of one business day and the elapsed time, and no alert, block or status change occurs

#### Scenario: AC-S5B-17 the queue names the income mismatch in words
- **GIVEN** Maria's case was referred by an income mismatch
- **WHEN** a loan officer opens the referral queue
- **THEN** the row shows the trigger in words, not as a bare code

#### Scenario: AC-HOL-10 the case timer counts business time and names what it skipped
- **GIVEN** a case referred Friday 2026-11-27 17:00 Manila, read on Tuesday 2026-12-01 at 09:00
- **WHEN** a loan officer opens it
- **THEN** the timer shows the target of one business day, the elapsed business time of 16 h, the due date and time, "Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)" and "Simulated calendar", not "4 days ago"

#### Scenario: AC-HOL-11 past the due time the timer says so and nothing else happens
- **GIVEN** a case whose business time is over 24 hours
- **WHEN** a loan officer opens it
- **THEN** the timer says the due time has passed, and no alert appears, no action is blocked and the status is unchanged

#### Scenario: AC-HOL-12 the queue and the case agree
- **GIVEN** the same referral on the queue and on the case
- **WHEN** a loan officer reads both
- **THEN** both show the same business elapsed time and the target of one business day

#### Scenario: AC-HOL-13 the timer degrades without the calendar
- **GIVEN** the calendar request fails
- **WHEN** a loan officer opens the queue and a referred case
- **THEN** both show the clock elapsed time as before, with no alert and no blocked action
