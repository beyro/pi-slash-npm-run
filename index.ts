import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type {
	ExtensionAPI,
	ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { Box, fuzzyFilter, Text } from "@earendil-works/pi-tui";

const RESULT_ENTRY_TYPE = "npm-run-result";
const MAX_OUTPUT_BYTES = 10 * 1024 * 1024;
const MISSING_PACKAGE_MESSAGE = "No package.json found in the current directory";

type ScriptMap = Record<string, string>;

type LoadScriptsResult =
	| { ok: true; scripts: ScriptMap }
	| { ok: false; message: string };

interface NpmRunResult {
	script: string;
	command: string;
	cwd: string;
	output: string;
	exitCode: number;
	killed: boolean;
	truncated: boolean;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function loadScripts(cwd: string): Promise<LoadScriptsResult> {
	let source: string;
	try {
		source = await readFile(join(cwd, "package.json"), "utf8");
	} catch (error) {
		if (isRecord(error) && error.code === "ENOENT") {
			return { ok: false, message: MISSING_PACKAGE_MESSAGE };
		}
		return { ok: false, message: `Could not read package.json: ${errorMessage(error)}` };
	}

	let packageJson: unknown;
	try {
		packageJson = JSON.parse(source);
	} catch (error) {
		return { ok: false, message: `Could not parse package.json: ${errorMessage(error)}` };
	}

	if (!isRecord(packageJson)) {
		return { ok: false, message: "Could not read package.json: expected a JSON object" };
	}
	if (packageJson.scripts !== undefined && !isRecord(packageJson.scripts)) {
		return { ok: false, message: "Could not read package.json: scripts must be an object" };
	}

	const scripts: ScriptMap = {};
	for (const [name, command] of Object.entries(packageJson.scripts ?? {})) {
		if (typeof command === "string") {
			scripts[name] = command;
		}
	}
	return { ok: true, scripts };
}

function noScriptsMessage(): string {
	return "No npm scripts found in the current directory's package.json";
}

export default function npmRunExtension(pi: ExtensionAPI): void {
	let cwd = process.cwd();
	let sessionContext: ExtensionContext | undefined;

	pi.on("session_start", (_event, ctx) => {
		cwd = ctx.cwd;
		sessionContext = ctx;
	});

	pi.registerEntryRenderer<NpmRunResult>(RESULT_ENTRY_TYPE, (entry, _options, theme) => {
		const result = entry.data;
		if (!result) {
			return new Text(theme.fg("error", "Invalid npm-run result"), 0, 0);
		}

		const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
		box.addChild(new Text(`${theme.fg("accent", "$")} ${result.command}`, 0, 0));
		box.addChild(
			new Text(result.output || theme.fg("dim", "(no output)"), 0, 0),
		);
		if (result.truncated) {
			box.addChild(new Text(theme.fg("warning", "Output truncated at 10 MiB."), 0, 0));
		}
		if (result.killed) {
			box.addChild(new Text(theme.fg("warning", "Pi terminated the script."), 0, 0));
		}
		const statusColor = result.exitCode === 0 ? "success" : "error";
		box.addChild(new Text(theme.fg(statusColor, `Exit code ${result.exitCode}`), 0, 0));
		return box;
	});

	pi.registerCommand("npm-run", {
		description: "Find and run a script from the current directory's package.json",
		getArgumentCompletions: async (argumentPrefix) => {
			const loaded = await loadScripts(cwd);
			if (!loaded.ok) {
				if (argumentPrefix.length === 0) {
					sessionContext?.ui.notify(loaded.message, "warning");
				}
				return null;
			}

			const scripts = Object.entries(loaded.scripts).map(([name, command]) => ({
				name,
				command,
			}));
			if (scripts.length === 0) {
				if (argumentPrefix.length === 0) {
					sessionContext?.ui.notify(noScriptsMessage(), "warning");
				}
				return null;
			}

			return fuzzyFilter(scripts, argumentPrefix, (script) =>
				`${script.name} ${script.command}`,
			).map((script) => ({
				value: script.name,
				label: script.name,
				description: script.command,
			}));
		},
		handler: async (args, ctx) => {
			const loaded = await loadScripts(ctx.cwd);
			if (!loaded.ok) {
				ctx.ui.notify(loaded.message, "warning");
				return;
			}
			if (Object.keys(loaded.scripts).length === 0) {
				ctx.ui.notify(noScriptsMessage(), "warning");
				return;
			}

			const scriptName = args.trim();
			if (!scriptName) {
				ctx.ui.notify('Press Space after "/npm-run" to choose a script.', "info");
				return;
			}
			if (!Object.hasOwn(loaded.scripts, scriptName)) {
				ctx.ui.notify(`Unknown npm script: ${scriptName}`, "error");
				return;
			}

			const command = `npm run ${scriptName}`;
			ctx.ui.setStatus("npm-run", `Running ${command}…`);
			try {
				const result = await pi.exec("npm", ["run", scriptName], {
					cwd: ctx.cwd,
					maxBuffer: MAX_OUTPUT_BYTES,
				});
				const output = [result.stdout, result.stderr]
					.filter((part) => part.length > 0)
					.join("\n");
				pi.appendEntry<NpmRunResult>(RESULT_ENTRY_TYPE, {
					script: scriptName,
					command,
					cwd: ctx.cwd,
					output,
					exitCode: result.code,
					killed: result.killed,
					truncated: result.truncated,
				});
				ctx.ui.notify(
					`${command} exited with code ${result.code}.`,
					result.code === 0 ? "info" : "error",
				);
			} catch (error) {
				ctx.ui.notify(`Failed to run ${command}: ${errorMessage(error)}`, "error");
			} finally {
				ctx.ui.setStatus("npm-run", undefined);
			}
		},
	});
}
