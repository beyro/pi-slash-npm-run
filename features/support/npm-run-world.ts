import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
	ExtensionAPI,
	ExtensionCommandContext,
	ExtensionContext,
	RegisteredCommand,
} from "@earendil-works/pi-coding-agent";
import {
	CombinedAutocompleteProvider,
	type AutocompleteItem,
	type AutocompleteSuggestions,
	type Component,
} from "@earendil-works/pi-tui";
import npmRunExtension from "../../index.js";

type CommandDefinition = Omit<RegisteredCommand, "name" | "sourceInfo">;
type EntryRenderer = (entry: unknown, options: unknown, theme: unknown) => Component;

type ExecCall = {
	command: string;
	args: string[];
	cwd?: string;
};

type AppendedEntry = {
	customType: string;
	data?: unknown;
};

export class NpmRunWorld {
	readonly execCalls: ExecCall[] = [];
	readonly notifications: Array<{ message: string; type?: string }> = [];
	readonly appendedEntries: AppendedEntry[] = [];
	lastSuggestions: AutocompleteSuggestions | null = null;
	lastAppliedLine = "";

	private readonly command: CommandDefinition & { name: string };
	private readonly context: ExtensionCommandContext;
	private readonly provider: CombinedAutocompleteProvider;
	private sessionStart: ((event: unknown, ctx: ExtensionContext) => unknown) | undefined;
	private entryRenderer: EntryRenderer | undefined;

	private constructor(readonly cwd: string) {
		let command: (CommandDefinition & { name: string }) | undefined;
		const pi = {
			on: (event: string, handler: (event: unknown, ctx: ExtensionContext) => unknown) => {
				if (event === "session_start") {
					this.sessionStart = handler;
				}
				return () => undefined;
			},
			registerCommand: (name: string, definition: CommandDefinition) => {
				command = { name, ...definition };
			},
			registerEntryRenderer: (_type: string, renderer: EntryRenderer) => {
				this.entryRenderer = renderer;
			},
			appendEntry: (customType: string, data?: unknown) => {
				this.appendedEntries.push({ customType, data });
			},
			exec: async (commandName: string, args: string[], options?: { cwd?: string; maxBuffer?: number }) => {
				this.execCalls.push({ command: commandName, args, cwd: options?.cwd });
				return await new Promise<{
					stdout: string;
					stderr: string;
					code: number;
					killed: boolean;
					truncated: boolean;
				}>((resolve, reject) => {
					execFile(
						commandName,
						args,
						{
							cwd: options?.cwd,
							encoding: "utf8",
							maxBuffer: options?.maxBuffer,
						},
						(error, stdout, stderr) => {
							if (error && typeof error.code !== "number" && error.code !== "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
								reject(new Error(error.message, { cause: error }));
								return;
							}
							let code = 0;
							if (error) {
								code = typeof error.code === "number" ? error.code : 1;
							}
							resolve({
								stdout,
								stderr,
								code,
								killed: Boolean(error?.killed),
								truncated: error?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER",
							});
						},
					);
				});
			},
		} as unknown as ExtensionAPI;

		npmRunExtension(pi);
		if (!command) {
			throw new Error("The extension did not register /npm-run");
		}
		this.command = command;
		this.context = {
			cwd,
			mode: "tui",
			hasUI: true,
			ui: {
				notify: (message: string, type?: string) => {
					this.notifications.push({ message, type });
				},
				setStatus: () => undefined,
			},
		} as unknown as ExtensionCommandContext;
		this.provider = new CombinedAutocompleteProvider(
			[
				{
					name: this.command.name,
					description: this.command.description,
					getArgumentCompletions: this.command.getArgumentCompletions,
				},
			],
			cwd,
		);
	}

	static async create(scripts?: Record<string, string>): Promise<NpmRunWorld> {
		const cwd = await mkdtemp(join(tmpdir(), "pi-npm-run-"));
		if (scripts) {
			await writeFile(
				join(cwd, "package.json"),
				JSON.stringify({ name: "npm-run-fixture", version: "1.0.0", private: true, scripts }),
			);
		}
		const world = new NpmRunWorld(cwd);
		await world.sessionStart?.({ reason: "startup" }, world.context);
		return world;
	}

	async cleanup(): Promise<void> {
		await rm(this.cwd, { recursive: true, force: true });
	}

	get completionItems(): AutocompleteItem[] {
		return this.lastSuggestions?.items ?? [];
	}

	async pressSpace(): Promise<void> {
		await this.complete("/npm-run ");
	}

	async search(query: string): Promise<void> {
		await this.complete(`/npm-run ${query}`);
	}

	async select(scriptName: string): Promise<void> {
		await this.pressSpace();
		const item = this.completionItems.find((candidate) => candidate.value === scriptName);
		if (!item || !this.lastSuggestions) {
			throw new Error(`Script ${scriptName} was not offered`);
		}
		const line = "/npm-run ";
		const applied = this.provider.applyCompletion(
			[line],
			0,
			line.length,
			item,
			this.lastSuggestions.prefix,
		);
		this.lastAppliedLine = applied.lines[0];
		const args = this.lastAppliedLine.slice(line.length).trim();
		await this.command.handler(args, this.context);
	}

	renderLastResult(): string {
		const entry = [...this.appendedEntries]
			.reverse()
			.find((candidate) => candidate.customType === "npm-run-result");
		if (!entry || !this.entryRenderer) {
			throw new Error("No npm-run result was appended");
		}
		const identity = (_color: string, text: string) => text;
		const theme = {
			fg: identity,
			bg: identity,
			bold: (text: string) => text,
		};
		const component = this.entryRenderer(
			{ data: entry.data },
			{ expanded: false },
			theme,
		);
		return component.render(120).join("\n");
	}

	private async complete(text: string): Promise<void> {
		this.lastSuggestions = await this.provider.getSuggestions([text], 0, text.length, {
			signal: new AbortController().signal,
		});
	}
}
