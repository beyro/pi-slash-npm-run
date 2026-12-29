# pi-slash-npm-run

Sometimes, I can't remember what I named my npm scripts so in pi, I start typing `npm run...` and then I need to open package.json to remind myself and it's a pain. So, here's a Pi extension that finds and runs scripts from the current directory's `package.json`.

## Install

Install the public GitHub package for your Pi user:

```bash
pi install git:github.com/beyro/pi-slash-npm-run
```

Restart Pi or run `/reload`. You can then use `/npm-run` in any project.

To install only for the current trusted project:

```bash
pi install --local git:github.com/beyro/pi-slash-npm-run
```

To try it without saving package settings:

```bash
pi -e git:github.com/beyro/pi-slash-npm-run
```

Requirements: Pi 1.12.0 or newer, Node.js 22.19 or newer, and npm.

For manual project-local installation, copy `index.ts` to `.pi/extensions/npm-run.ts` in a trusted project. Restart Pi or run `/reload`.

## Use

1. Type `/npm-run` and press Space.
2. Search by script name or command. Use the arrow keys to move through matches.
3. Press Enter to insert the selected script, then Enter again to run it.

You can also run a script directly:

```text
/npm-run test
```

Pi runs `npm run <script>` in the current working directory. The transcript shows the command, captured output, and exit code. Output is stored in a custom entry and is not sent to the model.

Pi shows a warning when `package.json` is missing, invalid, or contains no scripts. Script output is captured until the process exits, with a 10 MiB combined stdout/stderr limit.

## Develop

Install the locked dependencies and run every check:

```bash
npm ci
npm run check
```

Run the individual verification steps when needed:

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run test:bdd
```

The Vitest unit tests mock Pi's extension API and cover validation, failures, and rendering. The BDD scenarios use Pi's real autocomplete provider and execute a temporary npm script.

Coding agents should read `AGENTS.md` for the required workflow and project conventions.
