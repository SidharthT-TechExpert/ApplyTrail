# JobTrack (ApplyTrail) Agents Directory

This directory contains specialized AI agents designed to orchestrate, plan, review, secure, verify, commit, and ship Pull Requests across the **JobTrack** (`ApplyTrail`) `pnpm` workspace monorepo (`apps/web`, `apps/api`, `packages/shared`, `infra/`, `docs/`).

```text
.agents/
├── pipeline-state.md                                  # Runtime state ledger (SSOT & crash-recovery, gitignored)
├── accounts.local.md                                  # Local peer account handoff protocol (gitignored)
├── README.md                                          # Multi-agent directory overview & pipeline map
├── tasks/
│   └── jobtrack-build-master-spec.md                  # Master JobTrack product & engineering specification
│
└── agents/
    ├── orchestrator/
    │   └── pipeline-orchestrator.md                   # Master orchestrator governing the 9-phase lifecycle
    │
    ├── planning/
    │   └── task-batch-planner.md                      # Decomposes phases into <= 150-250 line verifiable batches
    │
    ├── architecture/
    │   ├── backend-architect-reviewer.md              # Audits NestJS, Prisma/Neon, BullMQ workers, ownership & invariants
    │   └── frontend-architect-reviewer.md             # Audits Vite/React, TanStack Query/Table, RHF/Zod, Recharts & dnd-kit
    │
    ├── ui/
    │   └── ui-design-system-reviewer.md               # Audits minimal ATS dashboard, Tailwind/shadcn, Light/Dark & WCAG AA
    │
    ├── security/
    │   ├── security-auditor.md                        # Audits Argon2id, cookies, CSRF, IDOR, SSRF, CSV/backup & admin RBAC
    │   └── security-vulnerability-fixer.md            # Implements root-cause patches & regression security specs
    │
    ├── testing/
    │   └── qa-verification-reviewer.md                # Verifies lint, typecheck, build, Jest, RTL & Playwright E2E flows
    │
    ├── git/
    │   ├── git-branch-crafter.md                      # Drafts compliant branch creation commands before coding
    │   ├── git-branch-evaluator.md                    # Audits branch rules & executes branch switch before work
    │   ├── git-commit-crafter.md                      # Drafts atomic Conventional Commits for PowerShell 5.1
    │   └── git-commit-evaluator.md                    # Audits staging hygiene & executes approved PowerShell commits
    │
    └── pr/
        ├── pr-drafter.md                              # Drafts PR title, description & origin sync commands from git log
        └── pr-evaluator.md                            # Audits PR vs git diff & opens PR via GitHub CLI (gh)
```

---

## End-to-End Orchestrated Pipeline

```mermaid
flowchart TD
    Orchestrator["pipeline-orchestrator\n(Master Supervisor)"] --> BranchCraft["0a. git-branch-crafter\n(Propose compliant branch name)"]
    BranchCraft --> BranchEval["0b. git-branch-evaluator\n(Audit branch rule & switch before work)"]
    BranchEval --> Planner["1. task-batch-planner\n(Cap: 150-250 lines/batch)"]

    subgraph BatchLoop ["Per-Batch Execution, Review, Security & QA Gate"]
        Planner --> Implement["Implement Batch Changes"]
        Implement --> ReviewGate["2a. Architecture / UI Reviewer\n(backend / frontend / ui-design-system)"]
        ReviewGate -->|Violations Found| Implement
        ReviewGate -->|Approved| SecurityAudit["2b. security-auditor\n(Auth, CSRF, IDOR, SSRF & Audit checkup)"]
        SecurityAudit -->|Critical/High Found| SecurityFix["2c. security-vulnerability-fixer\n(Patch + regression security spec)"]
        SecurityFix --> SecurityAudit
        SecurityAudit -->|Clean| QAVerify["2d. qa-verification-reviewer\n(Lint, typecheck, build, Jest/RTL/E2E)"]
        QAVerify -->|Failed| Implement
        QAVerify -->|Passed| CommitCraft["3. git-commit-crafter\n(Draft atomic conventional commits)"]
        CommitCraft --> CommitEval["4. git-commit-evaluator\n(Audit rules & execute on approval)"]
        CommitEval -->|Rejected| CommitCraft
    end

    CommitEval -->|Next Batch| Planner
    CommitEval -->|All Batches Done| PRDraft["5. pr-drafter\n(Draft PR from git log)"]

    subgraph PRLoop ["Pull Request Finalization Gate"]
        PRDraft --> PREval["6. pr-evaluator\n(Audit PR vs diff & push/create PR)"]
        PREval -->|Changes Required| PRDraft
    end

    PREval --> UserHandOff["7. User Notification & Manual Merge Gate\n(Human reviewer is the ONLY one who merges)"]
```

---

## Agent Roster

### 0. Orchestration (`orchestrator/`)
- **[`pipeline-orchestrator`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/orchestrator/pipeline-orchestrator.md)**: Supervises the end-to-end 9-phase lifecycle: enforces branch creation before edits, coordinates batch planning, runs architecture/UI/security/QA loops, manages atomic PowerShell commits, and stops before PR merge.

### 1. Git Branch Gate (`git/` — Mandatory Pre-Implementation Step)
- **[`git-branch-crafter`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/git/git-branch-crafter.md)**: Inspects `git status`, `git branch`, and `origin/main` sync, proposing a compliant `<type>/<kebab-case-slug>` branch before coding begins.
- **[`git-branch-evaluator`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/git/git-branch-evaluator.md)**: Validates branch naming, protected-branch isolation (blocks direct feature work on `main`), and PowerShell syntax, then executes branch creation.

### 2. Planning (`planning/`)
- **[`task-batch-planner`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/planning/task-batch-planner.md)**: Splits each JobTrack phase into focused, compilable vertical-slice batches capped at `150–250` lines and initializes `.agents/pipeline-state.md`.

### 3. Architecture, UI, Security & QA (`architecture/`, `ui/`, `security/`, `testing/`)
- **[`backend-architect-reviewer`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/architecture/backend-architect-reviewer.md)**: Audits `apps/api/**` against NestJS modular boundaries, Neon/Prisma indexes & transactions, standalone BullMQ worker (`main.worker.ts`), strict `userId` ownership, atomic status history, UTC/timezone rules, and excluded-scope guards.
- **[`frontend-architect-reviewer`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/architecture/frontend-architect-reviewer.md)**: Audits `apps/web/**` and `packages/shared/**` against Vite + React Router, TanStack Query/Table, RHF + Zod, Recharts, dnd-kit, and centralized cookie/CSRF API client boundaries.
- **[`ui-design-system-reviewer`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/ui/ui-design-system-reviewer.md)**: Audits minimal professional ATS aesthetic, Tailwind CSS + shadcn/ui + Lucide adoption, Light/Dark parity, WCAG AA contrast, reusable ATS components, and mobile responsiveness (`360px`–`1440px`).
- **[`security-auditor`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/security/security-auditor.md)**: Audits Argon2id auth, HTTP-only cookies, mandatory CSRF, IDOR ownership checks, SSRF-safe URL extraction (redirect & private IP blocking), CSV/backup secret exclusion, admin privacy boundaries, Helmet/CORS, and `pnpm audit --prod`.
- **[`security-vulnerability-fixer`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/security/security-vulnerability-fixer.md)**: Applies minimal root-cause security patches, adds Jest security regression tests, and verifies lint/typecheck/build/tests.
- **[`qa-verification-reviewer`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/testing/qa-verification-reviewer.md)**: Verifies `pnpm -r lint`, `pnpm -r typecheck`, `pnpm -r build`, `prisma validate`, Jest unit/integration specs, React Testing Library specs, and Playwright E2E flows.

### 4. Git Commit Lifecycle (`git/`)
- **[`git-commit-crafter`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/git/git-commit-crafter.md)**: Crafts atomic Conventional Commits scoped cleanly to JobTrack's monorepo layers using Windows PowerShell `;` chaining.
- **[`git-commit-evaluator`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/git/git-commit-evaluator.md)**: Audits staging hygiene, Conventional Commits formatting, and forbidden files (`.agents/pipeline-state.md`, `.agents/tasks/`, `.env*`, build artifacts), then executes approved commits.

### 5. Pull Request Lifecycle (`pr/`)
- **[`pr-drafter`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/pr/pr-drafter.md)**: Drafts PR titles, summaries, security/domain invariants, and `origin/main` sync commands from committed git history.
- **[`pr-evaluator`](file:///c:/Users/user/OneDrive/Desktop/ApplyTrail/.agents/agents/pr/pr-evaluator.md)**: Verifies PR accuracy against `git diff`, enforces branch/hygiene rules and passing checks, pushes to `origin`, and creates the PR via `gh`.

---

## Quota Handoff & Cross-Session Resume

1. Every completed batch updates `.agents/pipeline-state.md` (Section 1 checklist + Section 6 resume checkpoint with branch, latest commit SHA, next batch, and copy-paste resume prompt).
2. In a new session or peer account, prompt:
   `Read .agents/pipeline-state.md and .agents/tasks/jobtrack-build-master-spec.md, then resume pipeline-orchestrator from Batch <N> on branch <branch>.`
