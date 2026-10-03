# CLAUDE BUILD PROMPT — ZUARI MVP

You are a senior full-stack engineer, product designer, UX architect, and SaaS engineer.

Build a **working MVP of ZUARI**, a premium multi-company construction management platform.

Do not create a static concept, landing page, or fake dashboard. Build a functional application with real authentication, database persistence, role-based access, real project/task data, image uploads, responsive behavior, and two purpose-built interfaces.

---

## PRODUCT

**Name:** ZUARI  
**Tagline:** Build. Manage. Deliver.  
**Positioning:** The operating system for construction.  
**Core promise:** One platform. Every project.

ZUARI connects construction management in the office with execution on the construction site.

The core workflow is:

**PLAN → ASSIGN → BUILD → CAPTURE → VERIFY → ANALYZE → DELIVER**

---

# 1. TWO INTERFACES ARE REQUIRED

## A. ZUARI COMMAND CENTER — DESKTOP/WEB

This is the main management application.

Primary users:

- Directors
- Project Managers
- Engineers
- Office teams

It must support:

- Company dashboard
- Multiple projects
- Project overview
- Timeline/phases
- Tasks
- Progress
- Site activity
- Progress photos
- Issues/snags
- Team
- Activity history

Design it primarily for desktop/laptop screens.

---

## B. ZUARI SITE — MOBILE

This is a purpose-built mobile interface for:

- Site supervisors
- Site engineers

It is NOT simply the desktop dashboard made responsive.

Mobile must prioritize:

- Today's tasks
- Task updates
- Progress photography
- Site updates
- Issue reporting
- Quick actions
- Minimal typing
- Large touch targets

Recommended bottom navigation:

**Home | Tasks | + | Progress | More**

The central `+` should expose:

- Add Progress
- Report Issue
- Site Update

---

# 2. CORE CROSS-PLATFORM WORKFLOW

This workflow must actually work end-to-end.

### DESKTOP

Manager:

1. Creates company.
2. Creates project.
3. Adds users.
4. Assigns a supervisor.
5. Creates construction task.
6. Assigns task to supervisor.

### MOBILE

Supervisor:

7. Logs in.
8. Sees assigned project/tasks.
9. Opens task.
10. Changes status.
11. Captures/selects progress photo.
12. Adds note.
13. Submits update.
14. Can report an issue.

### DESKTOP

Manager:

15. Opens project.
16. Sees updated task.
17. Sees progress photo.
18. Sees issue.
19. Sees activity feed.
20. Sees project progress updated.

This is the primary MVP success criterion.

---

# 3. TECHNICAL REQUIREMENTS

First inspect the existing repository.

If a stack already exists, preserve it unless there is a strong technical reason to change it.

Preferred stack if starting from scratch:

- Next.js
- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- PostgreSQL
- Prisma
- Supabase or equivalent for authentication/storage

Use real persistence.

Do not create fake local-only data unless clearly used as seeded demo data.

Use a proper storage solution for progress images.

---

# 4. MULTI-TENANT SAAS

ZUARI supports multiple companies.

Architecture:

```text
Company
 ├── Users
 ├── Projects
 ├── Contractors
 └── Settings

Project
 ├── Members
 ├── Phases
 ├── Tasks
 ├── Progress Updates
 ├── Photos
 ├── Issues
 └── Activity
```

Company A must never be able to access Company B's private data.

A user should only see projects they are authorized to access.

Implement authorization on the server/API level, not only in the frontend.

---

# 5. ROLES

Implement:

### Director

- All company projects
- Dashboard
- Project creation
- Users
- Project activity
- Issues
- Progress

### Project Manager

- Assigned projects
- Tasks
- Timeline
- Progress
- Issues
- Team

### Site Supervisor

- Assigned projects
- Assigned tasks
- Task updates
- Progress photos
- Site updates
- Issues

Keep the permission model simple but extensible.

---

# 6. AUTHENTICATION

Implement:

- Signup
- Login
- Logout
- Company creation
- User profile
- Role
- Protected routes
- Session handling

Recommended onboarding:

```text
Sign Up
 ↓
Create Company
 ↓
Create Profile
 ↓
Dashboard
```

Provide an easy demo account/seed flow if appropriate.

---

# 7. DESKTOP DASHBOARD

Create a premium management dashboard.

It should answer:

### What is happening?

### What needs attention?

### What happened recently?

Display:

- Active projects
- Average project progress
- Tasks due today
- Overdue tasks
- Open issues
- Recent site activity

Example:

```text
12 Active Projects
64% Average Progress
8 Tasks Due Today
3 Projects Requiring Attention
```

Add a project list/table:

```text
Project
Progress
Status
Manager
Next Milestone
```

Clicking a project opens its workspace.

---

# 8. PROJECT CREATION

Fields:

- Project name
- Client
- Location
- Project type
- Start date
- Expected completion
- Budget
- Project manager
- Description

Types:

- Residential
- Commercial
- Hospitality
- Institutional
- Other

---

# 9. PROJECT WORKSPACE

Create:

```text
Overview
Timeline
Tasks
Site
Photos
Issues
Team
```

Fully implement all seven for the MVP.

Documents can be represented as a future/coming-soon module.

---

# 10. PROJECT OVERVIEW

Show:

- Project name
- Status
- Progress
- Start date
- Expected completion
- Budget
- Manager
- Open issues
- Recent activity
- Upcoming tasks

Make the project header visually strong.

Use progress indicators and status chips.

---

# 11. PROJECT TIMELINE

Create a simple construction phase timeline.

Example:

```text
Foundation       Complete
Structure        Complete
Masonry          72%
Electrical       35%
Plumbing         20%
Finishing         0%
```

Support:

- Phase name
- Start date
- End date
- Progress
- Status

Do NOT build a complex Primavera clone for the MVP.

---

# 12. TASK MANAGEMENT

Task fields:

- Title
- Description
- Project
- Phase
- Assignee
- Priority
- Start date
- Due date
- Status
- Progress

Statuses:

- Not Started
- In Progress
- Completed
- Verified

Managers can:

- Create
- Edit
- Assign
- Change status
- Change priority
- Set due date

Supervisors only see authorized/assigned work.

---

# 13. MOBILE HOME

Design specifically for a site supervisor.

Example:

```text
Good morning, Carlos

DONA PAULA VILLA
78% Complete

TODAY'S TASKS

Electrical Installation
Due Today
In Progress

Bathroom Waterproofing
Due Tomorrow
Not Started

QUICK ACTIONS

[ Add Progress ]
[ Report Issue ]
[ Site Update ]
```

Keep the UI extremely simple.

---

# 14. PROGRESS PHOTO — SIGNATURE MVP FEATURE

This is one of the most important ZUARI features.

Mobile workflow:

```text
Add Progress
 ↓
Camera / File Picker
 ↓
Photo
 ↓
Project
 ↓
Task / Activity
 ↓
Optional Note
 ↓
Submit
```

Store:

- Photo
- Project
- Task
- User
- Timestamp
- Note

If camera access is available in the browser/PWA, support it.

Provide file-picker fallback.

The photo must appear in the desktop project.

Do not build an isolated generic image gallery.

A photo is **project evidence**.

---

# 15. PROGRESS GALLERY

Desktop project gallery.

Group photos by date/activity.

Example:

```text
SEPTEMBER 19

Electrical Installation
[photo] [photo] [photo]

Masonry
[photo] [photo]

SEPTEMBER 18

Plumbing
[photo] [photo]
```

Each photo should display relevant metadata.

Support filtering by:

- Date
- Task
- User

Keep the experience premium and visual.

---

# 16. VISUAL PROJECT HISTORY

Create a simple chronological progress history:

```text
SEPT 12
Foundation
[photos]

SEPT 15
Structure
[photos]

SEPT 18
Masonry
[photos]

SEPT 19
Electrical
[photos]
```

This should feel like a visual construction journal.

---

# 17. ISSUES / SNAGS

Mobile users can report an issue.

Fields:

- Title
- Description
- Project
- Task/area
- Severity
- Photo
- Assignee
- Due date
- Status

Severity:

- Low
- Medium
- High
- Critical

Status:

- Open
- Assigned
- In Progress
- Resolved
- Closed

Managers can view and manage issues on desktop.

---

# 18. SITE UPDATE

Create a quick mobile site update form.

Fields:

- Work completed
- Work planned
- Workforce count
- Materials received
- Notes
- Photos

Keep this fast.

Avoid large forms.

---

# 19. ACTIVITY FEED

Every important action should create an activity record.

Example:

```text
10:42 AM
Carlos uploaded 3 progress photos
Electrical Installation

10:18 AM
Electrical Installation marked In Progress

09:45 AM
New issue reported
Water leakage — Floor 2

Yesterday
Masonry task assigned to Carlos
```

The activity feed should exist at project level.

---

# 20. PHOTO DATA MODEL

Use:

```text
Project
 ↓
Task / Activity
 ↓
Progress Update
 ↓
Progress Photo
 ↓
User + Timestamp
```

This is essential for future analytics and AI.

---

# 21. NOTIFICATIONS

Implement basic in-app notifications.

Examples:

- New task assigned
- Task overdue
- Issue reported
- Issue assigned
- Progress submitted
- Task completed

---

# 22. DEMO DATA

Seed realistic data.

Company:

**Coastal India Constructions**

Projects:

**Dona Paula Villa** — 78%

**Candolim Residence** — 54%

**Panaji Commercial Centre** — 32%

Create:

- Directors
- Project managers
- Supervisors
- Project phases
- Tasks
- Issues
- Progress photos
- Activity

Do not use obviously fake lorem ipsum data.

---

# 23. DESIGN SYSTEM — MUST FOLLOW

The product must use a consistent premium ZUARI design system.

## Brand colors

```text
River Green   #123C36
Coastal Teal  #3F6868
Sand          #D6C3A0
Laterite      #9A6047
Ivory         #F5F2EA
White         #FFFFFF
Charcoal      #18201E
```

Use River Green as the primary brand color.

Use Ivory as the primary background.

Use White for cards/surfaces.

Use Coastal Teal and Sand sparingly.

Laterite should be an occasional architectural accent, not a dominant UI color.

Functional colors such as red, amber and green may be used for system status, but keep them restrained.

---

# 24. TYPOGRAPHY

### Inter

Use for the actual application:

- Navigation
- Buttons
- Tables
- Forms
- Dashboard
- Labels
- Numbers
- Mobile UI

### Cormorant Garamond

Use selectively for:

- Marketing headings
- Brand statements
- Major project names
- Editorial moments

Do NOT use Cormorant everywhere.

Optional:

### IBM Plex Mono

For technical identifiers such as:

- Project IDs
- Reference numbers
- Invoice IDs

---

# 25. VISUAL STYLE

Target feeling:

> **Premium architecture studio + modern enterprise SaaS**

Use:

- Generous whitespace
- Precise grids
- Strong typography
- Thin borders
- Subtle shadows
- Restrained colors
- Large architectural photography
- Clear information hierarchy

Avoid:

- Construction yellow/black clichés
- Bright orange-heavy UI
- Generic crane illustrations
- Excessive gradients
- Excessive glassmorphism
- Cartoon illustrations
- Overly futuristic neon UI
- Cluttered dashboards

Premium should come from **precision and hierarchy**, not decoration.

---

# 26. DESKTOP DESIGN

Desktop:

- Dark River Green sidebar
- Ivory workspace
- White content cards
- Strong project headers
- Clean tables
- Timeline components
- Clear status indicators

Suggested layout:

```text
┌───────────────────────────────────────────────┐
│ ZUARI                    Search     Profile  │
├────────────┬──────────────────────────────────┤
│            │                                  │
│ Overview   │ Dashboard                        │
│ Projects   │                                  │
│ Tasks      │ KPI CARDS                        │
│ Workforce  │                                  │
│ Materials  │ PROJECTS                         │
│ Finance    │                                  │
│ Site       │ RECENT ACTIVITY                  │
│ Documents  │                                  │
│ Insights   │                                  │
└────────────┴──────────────────────────────────┘
```

---

# 27. MOBILE DESIGN

Mobile should not have the desktop sidebar.

Use:

```text
Home
Tasks
+
Progress
More
```

Prioritize:

- One-handed use
- Camera
- Large buttons
- Short forms
- Large photos
- Clear status
- Fast actions

The supervisor should be able to complete a progress update in a few interactions.

---

# 28. RESPONSIVE BEHAVIOR

The desktop and mobile experiences share the same data and backend but have different layouts.

Desktop:

**Management + Planning + Analysis**

Mobile:

**Execution + Capture + Communication**

Do not simply stack desktop cards on mobile.

Create intentional mobile layouts.

---

# 29. DATABASE

At minimum:

```text
Company
User
Project
ProjectMember
ProjectPhase
Task
TaskComment
ProgressUpdate
ProgressPhoto
Issue
SiteReport
Notification
ActivityLog
```

Use proper foreign keys.

All company-owned records must have a tenant relationship.

---

# 30. SECURITY

Implement:

- Authentication
- Server-side authorization
- Tenant isolation
- Project-level access
- Secure image uploads
- Validation
- Protected API routes
- Error handling
- Activity/audit logging

Never trust frontend role checks alone.

---

# 31. MVP NON-GOALS

Do NOT spend the majority of MVP development time on:

- Full accounting
- Complex procurement
- Full BOQ engine
- Advanced BIM
- 3D digital twin
- Computer vision
- Complex AI
- Full Primavera-level scheduling
- Enterprise integrations
- Huge settings systems

Create the architecture so these can be added later.

---

# 32. FUTURE MODULES

The architecture should leave room for:

```text
Workforce
Contractors
Materials
Procurement
BOQ
Budget
Expenses
Payments
Documents
Drawings
Inspections
Safety
Analytics
AI Intelligence
Weather Intelligence
Digital Twin
```

Advanced modules can be marked **Coming Soon** in the navigation.

Do not build fake functionality for them.

---

# 33. PRODUCT PRINCIPLE

Always remember:

> **ZUARI is the connection between the physical construction site and the people responsible for managing it.**

The desktop asks:

> **What is happening across my projects?**

The mobile asks:

> **What do I need to do and record on site?**

ZUARI connects both.

---

# 34. DEVELOPMENT PROCESS

Follow this order:

### Step 1
Inspect the existing project/repository and determine the current stack.

### Step 2
Create the implementation plan.

### Step 3
Define database schema and relationships.

### Step 4
Implement authentication and tenant isolation.

### Step 5
Implement companies, users, roles and projects.

### Step 6
Implement project dashboard, phases and tasks.

### Step 7
Implement mobile supervisor workflow.

### Step 8
Implement real image upload/storage.

### Step 9
Implement issues and site updates.

### Step 10
Implement desktop photo gallery and activity feed.

### Step 11
Polish responsive behavior and visual design.

### Step 12
Seed demo data.

### Step 13
Run the application and test the complete office → site → office workflow.

Fix errors before moving on.

---

# 35. QUALITY BAR

Do not leave:

- Broken buttons
- Dead navigation
- Fake forms
- Fake loading states
- Placeholder dashboards
- Unhandled errors
- Inconsistent spacing
- Inconsistent typography
- Mobile layouts that are obviously desktop layouts

Every core MVP action should work.

Use realistic empty states, loading states and error states.

---

# 36. FINAL ACCEPTANCE TEST

I should be able to:

```text
SIGN UP
 ↓
CREATE COMPANY
 ↓
CREATE PROJECT
 ↓
ADD SUPERVISOR
 ↓
CREATE TASK
 ↓
ASSIGN TASK
 ↓
OPEN MOBILE
 ↓
SEE TASK
 ↓
UPDATE TASK
 ↓
CAPTURE PHOTO
 ↓
ADD NOTE
 ↓
SUBMIT
 ↓
REPORT ISSUE
 ↓
OPEN DESKTOP
 ↓
SEE PHOTO
 ↓
SEE TASK UPDATE
 ↓
SEE ISSUE
 ↓
SEE ACTIVITY
 ↓
SEE PROJECT PROGRESS
```

If this complete workflow works smoothly, the MVP is successful.

---

# 37. FINAL INSTRUCTION

Build ZUARI as a **real product**, not a design exercise.

Prioritize:

1. Functional cross-platform workflow
2. Data integrity
3. Multi-company architecture
4. Mobile site usability
5. Desktop management usability
6. Photo/evidence workflow
7. Premium ZUARI design system

Keep the MVP focused.

The product should feel like:

> **A premium architectural operating system for construction.**

Not a generic project-management template.

**Build. Manage. Deliver.**
