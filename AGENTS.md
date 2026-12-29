# Coding Agent Guide

## Project scope

This repository provides a Pi extension that finds and runs npm scripts through `/npm-run`.

- `index.ts` is the runtime extension entry point.
- `test/` contains Vitest unit tests with mocked Pi boundaries.
- `features/` contains Playwright BDD scenarios and their integration harness.
- `eslint.config.ts` defines the flat lint configuration.
- `vitest.config.ts` defines the unit-test configuration.

## Setup and required checks

Use Node.js 22.19 or newer. Install the locked dependencies with `npm ci`.

Run `npm run check` before committing. This command runs typechecking, linting, unit tests, and BDD scenarios.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check strict TypeScript types. |
| `npm run lint` | Run ESLint, TypeScript ESLint, and SonarJS rules. |
| `npm run test:unit` | Run Vitest unit tests. |
| `npm run test:bdd` | Generate and run Playwright BDD scenarios. |
| `npm test` | Run both unit and BDD tests. |
| `npm run check` | Run every required verification step. |

Do not create commits or push changes unless the user requests them.

## Testing expectations

- Add unit tests for isolated logic, validation, error handling, and mocked Pi interactions.
- Use temporary directories for filesystem fixtures and remove them after each test.
- Keep unit tests independent from the developer's actual `package.json` and npm scripts.
- Use the BDD scenarios for complete user flows through Pi's real autocomplete provider.
- Propose Gherkin scenario changes and obtain user approval before implementing observable behavior changes.
- Run `npx vitest run test/npm-run.test.ts` for a focused unit-test run.
- Run `npx bddgen && npx playwright test` to regenerate and run all BDD scenarios.

## Linting expectations

The flat config enables these recommended rule sets:

- ESLint's `js.configs.recommended`.
- TypeScript ESLint's `recommendedTypeChecked`.
- SonarJS's `sonarjs.configs.recommended`, which provides SonarLint-style analysis.

Typed linting uses `projectService`. Keep TypeScript files included by `tsconfig.json` so type-aware rules cover them.

Fix reported issues instead of disabling rules. Document a narrow exception when a rule is genuinely inappropriate. Run `npm run lint:fix` for mechanical fixes, then review every change and rerun `npm run check`.

## Code conventions

- Use strict TypeScript, NodeNext modules, and ESM syntax.
- Use `.js` specifiers for relative TypeScript imports.
- Match the existing tabs, double quotes, and semicolons.
- Keep runtime dependencies minimal. Pi supplies its host packages; declare them as peer dependencies, not runtime dependencies.
- Validate script names before execution. Pass argument arrays to `pi.exec` instead of constructing shell commands.
- Capture session context during `session_start` because argument-completion callbacks do not receive command context.
- Keep script output in custom entries so it is not sent to the model.
- Do not commit generated test output, coverage, dependencies, credentials, or secrets.
