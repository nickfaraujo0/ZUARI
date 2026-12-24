# ZUARI — Data Model

Source of truth: [`zuari/prisma/schema.prisma`](../zuari/prisma/schema.prisma) (48 models, 23 enums, 14 migrations). This page explains the shape; the schema has every field.

**Rules that apply to every company-owned table**
- A `companyId` column with a foreign key to `Company`, deleting a company cascades.
- Every read goes through a scope helper in `src/lib/access.ts` (tenant + membership). Never query a company-owned table without one.
- Money is stored as numbers in rupees; times are stored in UTC and shown in IST.

## Models by area

| Area | Models |
|---|---|
| Company & people | `Company`, `User`, `CustomRole`, `ProjectMember`, `PasswordReset`, `PushSubscription` |
| Projects & work | `Project`, `ProjectPhase`, `Task`, `TaskComment`, `ProgressUpdate`, `ProgressPhoto`, `Issue`, `SiteReport`, `DelayLog` |
| Feeds | `Notification`, `ActivityLog` |
| Workforce | `Contractor`, `Worker`, `Attendance` |
| Materials & procurement | `Material`, `MaterialTxn`, `MaterialRequest`, `Supplier`, `PurchaseOrder`, `PurchaseOrderLine` |
| Inventory (tools/equipment) | `Warehouse`, `InventoryItem`, `InventoryTransfer`, `InventoryTxn` |
| Finance | `BudgetLine`, `Expense`, `RABill`, `RABillLine`, `ChangeOrder` |
| Documents | `Document`, `DocumentVersion`, `ClientShare` |
| Quality & safety | `InspectionTemplate`, `Inspection`, `InspectionItem`, `SafetyIncident`, `ToolboxTalk`, `ToolboxAttendee`, `Warranty`, `Rfi` |
| Messaging | `WaInbound` |
| Platform | `RateLimit` (fixed-window counters for login throttling and Ask ZUARI) |

## Enums (shared ones are mirrored in `@zuari/shared`)

| Enum | Values |
|---|---|
| `Role` | DIRECTOR, SITE_ENGINEER, ACCOUNTANT in use. PROJECT_MANAGER, SITE_SUPERVISOR, CONTRACTOR are retired: kept in the enum, not assignable (`ACTIVE_ROLES` in `@zuari/shared`) |
| `ProjectType` | RESIDENTIAL, COMMERCIAL, HOSPITALITY, INSTITUTIONAL, OTHER |
| `ProjectStatus` | PLANNING, ACTIVE, ON_HOLD, COMPLETED |
| `TaskStatus` | NOT_STARTED, IN_PROGRESS, COMPLETED, VERIFIED |
| `Priority` | LOW, MEDIUM, HIGH, URGENT |
| `Severity` | LOW, MEDIUM, HIGH, CRITICAL |
| `IssueStatus` | OPEN, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED |

`packages/shared` fails its tests if these drift from the schema (`npm run check:prisma`). Other enums (attendance, expenses, POs, documents, inspections, delays, bills, safety, inventory, change orders, RFIs) are server-only.

## Key relationships

```
Company 1─* User            User *─0..1 CustomRole
Company 1─* Project         Project *─* User  (via ProjectMember)
Project 1─* ProjectPhase 1─* Task 1─* ProgressUpdate 1─* ProgressPhoto
Task 1─* TaskComment        Project 1─* Issue (optional Task link, photos)
Project 1─* Document 1─* DocumentVersion       Project 1─* ClientShare
Project 1─* PurchaseOrder 1─* PurchaseOrderLine     Supplier 1─* PurchaseOrder
Project 1─* Expense · BudgetLine · RABill 1─* RABillLine · ChangeOrder · Rfi
Material 1─* MaterialTxn (the stock ledger)         Project 1─* MaterialRequest
Warehouse/Project ─ InventoryTransfer ─ InventoryTxn ─ InventoryItem
Worker 1─* Attendance (one site per worker per day)
```

## Invariants worth knowing

| Rule | Where enforced |
|---|---|
| Task `status` and `progress` are consistent; Completed/Verified = 100; Not started = 0; In progress clamps to 10–90 | `lib/task.ts` `taskData` |
| Quantity tasks: progress = done ÷ total; status follows | `lib/task.ts` `qtyData` |
| Phase progress = mean of its tasks; project progress = mean of phases | `lib/services.ts` `recomputeProgress` |
| A task with inspections can't be Verified until the latest inspection passes | server action |
| Stock on hand = received − used ± adjustments (ledger, not a counter) | `MaterialTxn` queries |
| A purchase order's delivery books stock; only approved POs can be ordered | `actions/procurement.ts` |
| Approved change orders add their amount to the project budget | `actions/changeorders.ts` |
| Inventory transfers can't double-spend under concurrency | transaction + stock check (tested in `e2e/inventory.mjs`) |
| Duplicate mobile submissions are ignored | `clientId` on progress/issue/update records |
| Photos are tied to company/project and carry the uploader | `ProgressPhoto` |
| Contractors see only their own photos and external documents | `photoScope`, `docScope` |
| A user's `tokenVersion` must match their session token | `lib/auth.ts` |

## Storage keys

Files are not in the database; rows hold a `storageKey`:

```
<companyId>/<projectId>/<uuid>.<jpg|png|webp>            photo original
<companyId>/<projectId>/<uuid>.<ext>.thumb.webp          800px thumbnail (photos only)
<companyId>/<projectId>/docs/<uuid>.<pdf|png|jpg|webp|docx|xlsx|pptx>
```

The layout is identical on local disk and in a bucket, so a folder copy is a valid migration.

## Migrations

- Add one with `npx prisma migrate dev --name <what>`; commit the generated SQL in `prisma/migrations/`.
- Production applies them with `prisma migrate deploy` (the container does it on start).
- Never edit an applied migration. Add a new one.
- Destructive changes (drop column/table) need a two-step release: stop reading it, then drop it later.
- Keep `packages/shared/src/enums.ts` in step when you add a shared enum value.

## Demo data

`npm run db:seed` resets and recreates the demo companies (Coastal India and Konkan Builders) with projects, photos, issues and activity. Seed photos are generated and watermarked "ZUARI DEMO IMAGE". It touches only the demo companies.
