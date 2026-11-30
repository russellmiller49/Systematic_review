# Permission Model

## Design

- **Capabilities, not role checks.** Code never asks "is admin?"; it asks
  `requirePermission(userId, projectId, 'screening.adjudicate')`. Roles map to capability sets in
  one matrix (`src/server/permissions/matrix.ts`). Adding a role or capability touches one file.
- **Server-side only enforcement.** Every service mutation starts with a permission check; UI
  hides what you can't do purely as a courtesy. API tests assert 403s.
- **Multiple roles per member** (`ProjectMember.roles: ProjectRole[]`): effective capabilities =
  union. A removed member (`status=REMOVED`) has **no** capabilities but their historical work
  remains attributed.
- Org roles are simpler: every ACTIVE `OWNER|ADMIN|MEMBER` may create organizations and projects;
  a project creator becomes that project's `OWNER`. `OWNER|ADMIN` additionally manage the
  organization's members and invitations. Org OWNER/ADMIN do **not** implicitly bypass project
  permissions (a librarian-run org must not let org admins alter screening data); access to an
  existing project still requires explicit project membership.

## Capability matrix

Capabilities: `project.view`, `project.edit`, `project.members`, `protocol.edit`,
`import.manage`, `dedup.manage`, `screening.decide`, `screening.adjudicate`,
`screening.configure`, `screening.assign`, `screening.prescreen`, `fulltext.manage` (upload/link/retrieval/OA auto-fetch),
`extraction.templates`, `extraction.perform`, `extraction.adjudicate`, `rob.tools`,
`rob.assess`, `rob.adjudicate`, `analysis.view`, `analysis.manage`, `prisma.snapshot`,
`audit.view`, `export.create`, plus the collaboration-suite capabilities (2026-07-21):
`references.view`, `references.manage`, `manuscript.view`, `manuscript.edit`,
`manuscript.comment`, `manuscript.manage`, `chat.participate`, `chat.manage`, `chat.assign`.

| Role \ Capability | view | edit | members | protocol | import | dedup | screen | adjudicate | scr.config | fulltext | ext.tmpl | extract | ext.adj | rob.tools | rob | rob.adj | analysis | analysis.manage | prisma | audit | export |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| OWNER | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| ADMIN | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| REVIEWER | ✅ | — | — | — | — | — | ✅ | — | — | — | — | — | — | — | — | — | — | — | — | ✅ | — |
| ADJUDICATOR | ✅ | — | — | — | — | — | ✅ | ✅ | — | ✅ | — | — | ✅ | — | — | ✅ | ✅ | — | — | ✅ | — |
| EXTRACTOR | ✅ | — | — | — | — | — | — | — | — | ✅ | — | ✅ | — | — | ✅ | — | — | — | — | ✅ | — |
| STATISTICIAN | ✅ | — | — | — | — | — | — | — | — | — | ✅ | ✅ | — | ✅ | ✅ | — | ✅ | ✅ | ✅ | ✅ | ✅ |
| LIBRARIAN | ✅ | — | — | ✅ | ✅ | ✅ | — | — | — | ✅ | — | — | — | — | — | — | — | — | ✅ | ✅ | ✅ |
| PANEL_MEMBER | ✅ | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | ✅ | — | — | ✅ | — |
| TRAINEE | ✅ | — | — | — | — | — | ✅* | — | — | ✅ | — | ✅* | — | — | ✅* | — | — | — | — | — | — |
| OBSERVER | ✅ | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | ✅ | — | — | ✅ | — |

\* TRAINEE acts like REVIEWER/EXTRACTOR/ROB-assessor but their stage participation is expected to
be supervised (workflow convention; same capabilities as the corresponding worker role — the
matrix exists so this can be tightened, e.g. "trainee decisions always dual-screened").

Collaboration-suite columns (kept out of the wide table above for readability; matrix.ts is
authoritative in code):

| Capability | Granted to |
|---|---|
| `references.view` | every role |
| `references.manage` | LIBRARIAN, STATISTICIAN (+ OWNER/ADMIN) |
| `manuscript.view` | every role |
| `manuscript.comment` | every role EXCEPT OBSERVER (PANEL_MEMBER's job is feedback) |
| `manuscript.edit` (any section) | ADJUDICATOR, STATISTICIAN, LIBRARIAN (+ OWNER/ADMIN) |
| `manuscript.manage` (structure/assign/approve) | OWNER/ADMIN only |
| `chat.participate` (read + post + DMs) | every role incl. OBSERVER — chat is communication, not work product |
| `chat.manage` (topics/archive/moderate) | OWNER/ADMIN only |
| `chat.assign` (assignment messages) | OWNER/ADMIN only |

Additional invariants enforced in services, beyond the matrix:

- You can only create/update **your own** screening decisions, extraction forms, and RoB
  assessments (`reviewerId`/`extractorId`/`assessorId` always come from the session).
- A REVIEWER can decide citation-stage pairs assigned to them or authorized by an active
  title/abstract quota, including explicitly saved No target access. The latter creates
  assignments only when the reviewer submits a decision, preserving independent review
  capacity and blinding. Assignment creation,
  workload inspection, quota changes, and pending-assignment resets require
  `screening.assign` (OWNER/ADMIN). Combined queues require this permission on
  the guideline and every member PICO. Reviewers can still vote and read their own progress.
- Starting or rescoring AI prescreening, managing AI runs, and changing score
  visibility or queue ranking require `screening.prescreen` (OWNER/ADMIN).
  Reviewer access to existing scores still follows the stage's visibility setting.
- Assignment resets require an audit reason and remove only PENDING rows with no saved decision;
  completed assignments, decisions, conflicts, and stage results are preserved.
- Adjudicating your own two-way conflict is refused when the adjudicator is one of the
  conflicting reviewers **and** another eligible adjudicator exists (warn-and-allow with audit
  note otherwise — small teams are real).
- Blinded reads: `screening.decide` grants access to *your* decisions; others' decisions require
  the citation to be fully screened + stage unblinded, or `screening.adjudicate`.
- The personal screening navigator is limited to the current user's active assignments. It may
  expose that user's decision, the aggregate number of completed active assignments, and a final
  stage result, but never another reviewer's identity, vote, note, label, or exclusion reason.
  Its **One screener reviewed** filter means exactly one completed assignment and no final result.
- Shared screening keywords are readable with `project.view` and manageable with
  `screening.decide`. Keyword grouping evaluates citation title/abstract metadata only and
  cannot expose another reviewer's decision data.
- `project.members`: role changes and removals always write audit events with previous/new roles.
- GRADE audit rows require current `analysis.view` (or `project.edit`), even for a former actor;
  GRADE/ANALYSIS exports require both `export.create` and `analysis.view`.
- OBSERVER/PANEL_MEMBER are read-only for all DOMAIN work product by construction. Two scoped
  exceptions (2026-07-21): both may post in team chat (`chat.participate`), and PANEL_MEMBER may
  write manuscript comments (`manuscript.comment`) — pinned by matrix.test.ts.
- A manuscript section's ASSIGNEE may lock/edit/version that one section even without
  `manuscript.edit` (assignment-gated editing, mirroring the REVIEWER screening precedent);
  APPROVED sections refuse locks and content writes for everyone until reopened by a manager.
- DIRECT chat channels are visible only to their fixed participant set — every read/post path
  returns 404 (not 403) to non-participants so a DM's existence never leaks. Message authors
  edit/delete their own messages; `chat.manage` may delete any (audited with a snippet); only
  the assignee can complete their own `ChatAssignmentTask`.

## Mechanics

```ts
requirePermission(ctx, projectId, cap)   // throws ForbiddenError
getMembership(userId, projectId)         // cached per-request; ACTIVE members only
can(roles: ProjectRole[], cap): boolean  // pure, unit-tested against the matrix table above
```

Session context (`ctx`) = `{ userId }` from Auth.js JWT. Services take `ctx` as the first
argument; nothing trusts client-supplied user IDs.
