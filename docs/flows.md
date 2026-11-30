# How the app works, step by step

One page of diagrams for the whole product. Read them in order: the big picture, the happy path, the decision, the referral, the booking, the failures, then the side areas. Everything outside the repo (bureau, KYC/AML, core banking, virus scan, OCR) is SIMULATED behind ports.

## 1. The big picture
Who uses what, and where the data lives.

```mermaid
flowchart TB
  subgraph Staff["Staff (browser)"]
    LO[Loan officer]
    AP[Approver]
    OPS[Loan ops and supervisor]
    CO[Compliance]
    DM[Demo operator]
    CX[Collections and rule-set roles]
  end
  Staff -->|sign in, screens| CON["Console (Next.js, Vercel)\nholds the session cookie"]
  CON -->|"/api/session, /api/bff/*\nbearer token, server side"| API["API (NestJS, Render)\nJWT guard, role guard, rules in services"]
  API --> DB[(PostgreSQL)]
  API -->|BureauPort| BUR[SIMULATED bureau]
  API -->|KycAmlPort| KYC[SIMULATED KYC and AML]
  API -->|CorePort| CORE[SIMULATED core banking]
  API -->|VirusScanPort, OcrPort| DOC[SIMULATED scan and OCR]
```

The browser never talks to the API. The console's server does, so the token stays out of page scripts and the API needs no CORS.

## 2. The happy path: Maria, auto-approved and booked (F1)
Every arrow is something you can see on screen or in the case history.

```mermaid
sequenceDiagram
  autonumber
  actor P as paolo (loan officer)
  participant C as Console
  participant A as API
  participant S as Simulators
  participant D as Database
  actor M as marco (loan ops)
  actor E as ella (supervisor)
  P->>C: New application: Maria, 150000, 24 months, consents
  C->>A: POST /applications
  A->>A: validate product limits, duplicate check
  A->>D: save application and Submitted history first
  A->>S: bureau and KYC check, timeout and retries
  S-->>A: Maria data
  A->>A: decide: knockouts, score 742, band A
  A->>D: decision record, status Auto-approved
  A-->>C: case with outcome and reason codes
  P->>C: Accept offer (simulated e-signature)
  C->>A: accept offer
  A->>D: status Offer accepted
  M->>C: Prepare booking
  A->>D: status Pending booking approval
  E->>C: Approve booking
  Note over A: a different user than the preparer (maker-checker)
  A->>D: lock application row, one transaction
  A->>S: create account, schedule, disbursement with idempotency key
  S-->>A: account and 24-row schedule
  A->>D: status Booked, history entry
  A-->>C: Booked, account, schedule, history
```

## 3. What the decision does with an application
The automated decision, in order. It is a pure function of the stored inputs and the rule-set version, so it can be replayed.

```mermaid
flowchart TD
  IN[Application saved] --> CHK{Bureau and KYC answer?}
  CHK -->|outage or timeout| REFO["Referred: bureau or KYC unavailable\nnot consulted, never declined"]
  CHK -->|yes| KO{Knockouts}
  KO -->|"sanctions hit"| SAN["Declined, escalated to Compliance\ncase becomes read-only"]
  KO -->|"age, default, debt-to-income"| DEC[Declined with reason codes]
  KO -->|pass| SC[Scorecard and band]
  SC -->|"score under 600"| DEC
  SC -->|"600 to 699"| REF[Referred]
  SC -->|"700 or more"| LIM{Amount within the auto-approval limit?}
  LIM -->|yes| AUTO[Auto-approved]
  LIM -->|no| REF
  AUTO --> TR{Referral trigger?}
  TR -->|"thin file, related party"| REF
  TR -->|none| OUT[Outcome stored with its inputs and rule-set version]
  REF --> OUT
  DEC --> OUT
  REFO --> OUT
  SAN --> OUT
```

## 4. A referred case: Joel, from review to approval (F2)

```mermaid
sequenceDiagram
  autonumber
  actor P as paolo (loan officer)
  participant A as API
  actor R as rina (approver, limit 1,000,000)
  actor K as carlos (approver, limit 100,000)
  P->>A: submit Joel, 200000 over 36 months
  A-->>P: Referred, thin file, score 612
  P->>A: open /referrals, read rule results, score, trigger, bureau summary
  P->>A: recommend counter-offer 120000 over 36 months
  Note over A: differs from the automated outcome, so a reason code and rationale are required
  A-->>P: Recommended
  R->>A: open /approvals, approve
  A->>A: limit read from the rule set pinned to the application
  alt amount within the limit
    A-->>R: Approved
  else amount above the limit (carlos)
    K->>A: approve
    A-->>K: blocked, status Escalated
  end
  P->>A: accept offer, which is the counter-offer
  Note over P,A: booking continues as in section 2
```

## 5. Booking, and why it cannot happen twice

```mermaid
flowchart TD
  A[Supervisor approves booking] --> B{Same user as the preparer?}
  B -->|yes| X1[Refused]
  B -->|no| C[Begin transaction, lock the application row]
  C --> D{Status is Pending booking approval?}
  D -->|no| X2[Refused, nothing changes]
  D -->|yes| E{Idempotency key already used?}
  E -->|same key, same application| R[Return the stored result: no second account]
  E -->|different key for a booked application| X3[Refused]
  E -->|new| F[Core creates account, schedule, disbursement]
  F -->|ok| G[Booked, history entry, commit]
  F -->|fails after bounded attempts| H[Booking failed, key and approval kept]
```

## 6. The failure case and the safe retry
This is the one the video must show. The demo operator arms the failure with a button on the Demo page (S12a), which calls the same API route.

```mermaid
sequenceDiagram
  autonumber
  actor DO as demo operator (Demo page button)
  actor E as ella
  actor M as marco
  participant A as API
  participant Core as SIMULATED core
  DO->>A: Make the next booking fail: PUT /dev/simulators/core, outage for 3 calls
  E->>A: approve booking
  A->>Core: create account, attempt 1, 2, 3
  Core--xA: unavailable
  A-->>E: status Booking failed, nothing was created
  Note over A: the approval and the idempotency key are kept
  M->>A: open /booking-failed, Retry booking
  A->>Core: create account, same key
  Core-->>A: account and schedule
  A-->>M: Booked, exactly one account
  Note over A,Core: if the core had committed before the reply was lost, the retry finds the existing account
```

## 7. The whole life of an application

```mermaid
stateDiagram-v2
  [*] --> Submitted
  Submitted --> AutoApproved: band approve
  Submitted --> Referred: band refer, trigger, outage
  Submitted --> Declined: knockout or low score
  Referred --> Recommended: loan officer, reason if override
  Recommended --> Approved: approver within limit
  Recommended --> Declined: approver declines
  Recommended --> Escalated: above the limit
  AutoApproved --> OfferAccepted: simulated acceptance
  Approved --> OfferAccepted: simulated acceptance
  OfferAccepted --> PendingBooking: loan ops prepares
  PendingBooking --> Booked: supervisor approves
  PendingBooking --> BookingFailed: core did not confirm
  BookingFailed --> Booked: retry with the same key
  AutoApproved --> Expired: offer older than 7 days
  Approved --> Expired: offer older than 7 days
  Submitted --> Withdrawn: loan officer, with a reason
  Referred --> Withdrawn: loan officer, with a reason
  Booked --> [*]
  Declined --> [*]
  Withdrawn --> [*]
  Expired --> [*]
```

## 8. Around the case

```mermaid
flowchart LR
  CASE[Case page] --> DOCS["Documents\nchecklist, upload, virus scan,\nverify or reject, versions"]
  DOCS --> OCR["Simulated OCR of proof of income"]
  OCR -->|"income more than 10% off"| MIS[Income mismatch: moves an Auto-approved case to Referred]
  CASE --> CONS["Consent\ngrant, revoke, re-grant\nrevoked consent blocks six actions"]
  CASE --> CLOSE["Withdraw or cancel\nwith a reason, loan officer only"]
  CASE --> HIST[Case history: every step, who, when]
```

## 9. Outside the lending flow

```mermaid
flowchart TD
  subgraph Rules["Rule sets (celia, leo)"]
    R1[Draft] --> R2[Submit for review] --> R3["Publish by a different user\nwith an effective date"]
    R3 --> R4[New applications pin the version in force]
    R3 --> R5[Rollback creates a new draft]
    R1 --> RT[Test run: re-decide stored applications, compare]
  end
  subgraph Coll["Collections (jun)"]
    C1["Demo operator marks an installment missed\non a booked loan"] --> C2[Daily simulated feed]
    C2 --> C3[Case in a delinquency bucket]
    C3 --> C4["Contact log and promise to pay\nhours and frequency rules"]
  end
  subgraph Rep["Reports (ella)"]
    P1[Funnel] --- P2[Turnaround and SLA] --- P3[Decision mix] --- P4[Collections performance]
  end
```

## 10. Where each role lands

| Role | User | Home screen | Other screens |
|---|---|---|---|
| Loan officer | paolo | Applications | New application, Referrals, case page |
| Approver | rina, carlos | Approvals | case page |
| Loan ops | marco | Booking queue | Booking failed |
| Supervisor | ella | Booking queue | Booking failed, Reports |
| Compliance | diane | Compliance queue | consent records |
| Demo operator | demo | Demo | none |
| Credit risk, tenant admin | celia, leo | Rule sets | none |
| Collections | jun | Collections | none |
