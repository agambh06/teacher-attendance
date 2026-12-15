============================================================
FILE: AGENTS.md
============================================================

# Project Instructions

This repository contains a frontend and backend application.

## General principles

When modifying this repository:

- Prefer simple, readable, maintainable code.
- Avoid unnecessary duplication.
- Avoid over-engineering.
- Prefer generic and reusable solutions when they provide real value.
- Reuse existing types, components, utilities, hooks, services, and
  abstractions before creating new ones.
- Follow the existing project architecture and naming conventions.
- Keep changes scoped to the requested task.
- Preserve existing working behavior unless the task requires changing it.
- Do not introduce unnecessary dependencies.
- Do not create speculative abstractions for possible future requirements.
- Never claim that a validation command passed unless it was actually run.

## Frontend

When creating, modifying, refactoring, or reviewing frontend code,
follow the `frontend-conventions` skill located at:

`agents/skills/frontend-conventions/SKILL.md`

This includes frontend pages, components, hooks, services, utilities,
types, styling, and frontend tests.

## Backend

No dedicated backend skill is currently defined.

When working on backend code, follow the existing backend architecture
and the general principles in this file.

## Full-stack tasks

For tasks that modify both frontend and backend:

- Apply the `frontend-conventions` skill to all frontend changes.
- Follow the existing backend architecture for backend changes.
- Keep the API contract between frontend and backend strongly typed
  and consistent.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
