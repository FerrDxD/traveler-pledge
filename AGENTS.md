# A Traveler Pledge — Agent Guide

## Context

Build the MVP of a single-player, browser-based 2D top-down pixel-art action-adventure RPG. The playable protagonist is Regara. The MVP is a desktop-first vertical slice; mobile, accounts, cloud saves, multiplayer, farming, crafting, and monetization are out of scope unless the user explicitly changes scope.

## Read the source of truth

- **Before changing product behavior or scope**, consult [`docs/PRD.md`](docs/PRD.md).
- **Before changing code structure, data flow, dependencies, or technical boundaries**, consult [`docs/ARCHITECT.md`](docs/ARCHITECT.md).
- **Before creating or changing visual assets, UI, or audio direction**, consult [`docs/DESIGN.md`](docs/DESIGN.md).
- If these documents conflict, PRD governs product requirements, ARCHITECT governs technical decisions, and DESIGN governs visual direction within those requirements. Surface unresolved conflicts instead of silently choosing a new product decision.
- Treat items explicitly marked as assumptions, starting values, or open decisions as provisional. Do not present them as finalized requirements.

## Product and technical constraints

- MVP is single-player, loaded online in a modern desktop browser, with browser-local progress and no backend.
- Keep game/domain logic independent of PixiJS. PixiJS belongs to presentation/rendering; pure logic should remain testable without a browser.
- Prefer data-driven definitions for items, enemies, attacks, quests, dialogs, notes, and area metadata. Validate external/content/save data at boundaries and preserve save schema versioning.
- Keep the architecture lightweight for a solo, part-time project. Reuse existing patterns and dependencies before introducing new infrastructure.
- Preserve pixel-art readability and combat telegraphs. Avoid visual effects that obscure gameplay; honor remappable controls and reduced screen shake.
- Keep MVP scope bounded. Put post-MVP ideas in the relevant backlog rather than adding them to the current implementation.

## Working in this repository

- Inspect the existing files and conventions before editing. Preserve existing user work and make the smallest complete change that satisfies the request.
- For behavior changes, identify the owning layer and add or update focused tests for domain/simulation logic where practical.
- Keep content and save formats compatible with the documented contracts. If a change affects persisted data or a public interface, document migration/compatibility implications before implementation.
- Do not invent assets, licenses, palette values, font choices, or gameplay balance values. Use placeholders only when clearly labeled and appropriate to the task.
- Update the relevant documentation when a shipped decision, user-visible behavior, or technical contract changes; explain rationale where it is not obvious from the implementation.

## Verification

- Determine available scripts and tooling from the repository configuration before running checks; do not assume a command exists.
- Run the most relevant available tests, type checks, lint, or build after code changes. Report checks that could not be run and why.
- For documentation-only changes, verify links and paths against the repository and ensure claims match the source documents.
- In the final response, summarize the outcome and list verification performed without claiming checks that were not run.
