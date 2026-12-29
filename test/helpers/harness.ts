import type {
	ExtensionAPI,
	ExtensionCommandContext,
	ExtensionContext,
	RegisteredCommand,
} from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import { vi } from "vitest";
import npmRunExtension from "../../index.js";

type CommandDefinition = Omit<RegisteredCommand, "name" | "sourceInfo">;
type SessionStartHandler = (event: unknown, ctx: ExtensionContext) => unknown;
type EntryRenderer = (entry: unknown, options: unknown, theme: unknown) => Component;
type AppendEntry = (customType: string, data?: unknown) => void;
type Notify = ExtensionContext["ui"]["notify"];
type SetStatus = ExtensionContext["ui"]["setStatus"];

export async function createHarness(cwd: string) {
	let command: (CommandDefinition & { name: string }) | undefined;
	let sessionStart: SessionStartHandler | undefined;
	let entryRenderer: EntryRenderer | undefined;
	const exec = vi.fn<ExtensionAPI["exec"]>();
	const appendEntry = vi.fn<AppendEntry>();
	const notify = vi.fn<Notify>();
	const setStatus = vi.fn<SetStatus>();
	const pi = {
		on: (event: string, handler: SessionStartHandler) => {
			if (event === "session_start") {
				sessionStart = handler;
			}
			return () => undefined;
		},
		registerCommand: (name: string, definition: CommandDefinition) => {
			command = { name, ...definition };
		},
		registerEntryRenderer: (_type: string, renderer: EntryRenderer) => {
			entryRenderer = renderer;
		},
		appendEntry,
		exec,
	} as unknown as ExtensionAPI;

	npmRunExtension(pi);
	if (!command) {
		throw new Error("The extension did not register /npm-run");
	}
	const registeredCommand = command;
	const context = {
		cwd,
		ui: { notify, setStatus },
	} as unknown as ExtensionCommandContext;
	await sessionStart?.({ reason: "startup" }, context);

	return {
		command: registeredCommand,
		context,
		exec,
		appendEntry,
		notify,
		setStatus,
		renderEntry(data: unknown): string {
			if (!entryRenderer) {
				throw new Error("The extension did not register a result renderer");
			}
			const identity = (_color: string, text: string) => text;
			const component = entryRenderer(
				{ data },
				{ expanded: false },
				{ fg: identity, bg: identity, bold: (text: string) => text },
			);
			return component.render(120).join("\n");
		},
	};
}

export type Harness = Awaited<ReturnType<typeof createHarness>>;

export function getCompletions(harness: Harness, prefix: string) {
	const complete = harness.command.getArgumentCompletions;
	if (!complete) {
		throw new Error("The command does not provide completions");
	}
	return complete(prefix);
}
