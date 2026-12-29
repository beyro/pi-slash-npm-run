import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createHarness, getCompletions } from "./helpers/harness.js";

const temporaryDirectories: string[] = [];

afterEach(async () => {
	await Promise.all(
		temporaryDirectories.splice(0).map((directory) =>
			rm(directory, { recursive: true, force: true }),
		),
	);
});

async function createProject(packageJson?: unknown): Promise<string> {
	const cwd = await mkdtemp(join(tmpdir(), "npm-run-unit-"));
	temporaryDirectories.push(cwd);
	if (packageJson !== undefined) {
		await writePackage(cwd, JSON.stringify(packageJson));
	}
	return cwd;
}

async function writePackage(cwd: string, source: string): Promise<void> {
	await writeFile(join(cwd, "package.json"), source);
}

describe("npm-run command", () => {
	it("registers the command and its completion provider", async () => {
		const cwd = await createProject();
		const harness = await createHarness(cwd);

		expect(harness.command.name).toBe("npm-run");
		expect(harness.command.description).toContain("package.json");
		expect(harness.command.getArgumentCompletions).toBeTypeOf("function");
	});

	it("lists every script with its command", async () => {
		const cwd = await createProject({
			scripts: { dev: "vite", build: "tsc", test: "vitest" },
		});
		const harness = await createHarness(cwd);

		expect(await getCompletions(harness, "")).toEqual([
			{ value: "dev", label: "dev", description: "vite" },
			{ value: "build", label: "build", description: "tsc" },
			{ value: "test", label: "test", description: "vitest" },
		]);
	});

	it("fuzzy-filters scripts by name", async () => {
		const cwd = await createProject({
			scripts: { dev: "vite", build: "tsc", test: "vitest" },
		});
		const harness = await createHarness(cwd);

		expect(await getCompletions(harness, "bui")).toEqual([
			{ value: "build", label: "build", description: "tsc" },
		]);
	});

	it("searches script commands as well as names", async () => {
		const cwd = await createProject({
			scripts: { dev: "vite", build: "tsc", test: "vitest" },
		});
		const harness = await createHarness(cwd);

		expect(await getCompletions(harness, "vite")).toEqual([
			{ value: "dev", label: "dev", description: "vite" },
			{ value: "test", label: "test", description: "vitest" },
		]);
	});

	it("warns when package.json is missing", async () => {
		const cwd = await createProject();
		const harness = await createHarness(cwd);

		expect(await getCompletions(harness, "")).toBeNull();
		expect(harness.notify).toHaveBeenCalledWith(
			"No package.json found in the current directory",
			"warning",
		);
	});

	it("warns when package.json is invalid", async () => {
		const cwd = await createProject();
		await writePackage(cwd, "{not-json");
		const harness = await createHarness(cwd);

		expect(await getCompletions(harness, "")).toBeNull();
		expect(harness.notify).toHaveBeenCalledWith(
			expect.stringContaining("Could not parse package.json"),
			"warning",
		);
	});

	it("warns when package.json has no scripts", async () => {
		const cwd = await createProject({ scripts: {} });
		const harness = await createHarness(cwd);

		expect(await getCompletions(harness, "")).toBeNull();
		expect(harness.notify).toHaveBeenCalledWith(
			"No npm scripts found in the current directory's package.json",
			"warning",
		);
	});

	it("explains how to choose a script when arguments are empty", async () => {
		const cwd = await createProject({ scripts: { test: "vitest" } });
		const harness = await createHarness(cwd);

		await harness.command.handler("", harness.context);

		expect(harness.notify).toHaveBeenCalledWith(
			'Press Space after "/npm-run" to choose a script.',
			"info",
		);
		expect(harness.exec).not.toHaveBeenCalled();
	});

	it("rejects unknown script names without executing npm", async () => {
		const cwd = await createProject({ scripts: { test: "vitest" } });
		const harness = await createHarness(cwd);

		await harness.command.handler("missing", harness.context);

		expect(harness.notify).toHaveBeenCalledWith("Unknown npm script: missing", "error");
		expect(harness.exec).not.toHaveBeenCalled();
		expect(harness.appendEntry).not.toHaveBeenCalled();
	});

	it("runs a selected script and records its result", async () => {
		const cwd = await createProject({ scripts: { test: "vitest" } });
		const harness = await createHarness(cwd);
		harness.exec.mockResolvedValue({
			stdout: "Tests passed\n",
			stderr: "",
			code: 0,
			killed: false,
			truncated: false,
		});

		await harness.command.handler("test", harness.context);

		expect(harness.exec).toHaveBeenCalledWith("npm", ["run", "test"], {
			cwd,
			maxBuffer: 10 * 1024 * 1024,
		});
		expect(harness.appendEntry).toHaveBeenCalledWith("npm-run-result", {
			script: "test",
			command: "npm run test",
			cwd,
			output: "Tests passed\n",
			exitCode: 0,
			killed: false,
			truncated: false,
		});
		expect(harness.notify).toHaveBeenCalledWith("npm run test exited with code 0.", "info");
		expect(harness.setStatus).toHaveBeenLastCalledWith("npm-run", undefined);
	});

	it("records stderr and a failing exit code", async () => {
		const cwd = await createProject({ scripts: { test: "vitest" } });
		const harness = await createHarness(cwd);
		harness.exec.mockResolvedValue({
			stdout: "",
			stderr: "Tests failed\n",
			code: 1,
			killed: false,
			truncated: false,
		});

		await harness.command.handler("test", harness.context);

		expect(harness.appendEntry).toHaveBeenCalledWith(
			"npm-run-result",
			expect.objectContaining({ output: "Tests failed\n", exitCode: 1 }),
		);
		expect(harness.notify).toHaveBeenCalledWith("npm run test exited with code 1.", "error");
	});

	it("reports execution errors and clears the status", async () => {
		const cwd = await createProject({ scripts: { test: "vitest" } });
		const harness = await createHarness(cwd);
		harness.exec.mockRejectedValue(new Error("npm unavailable"));

		await harness.command.handler("test", harness.context);

		expect(harness.notify).toHaveBeenCalledWith(
			"Failed to run npm run test: npm unavailable",
			"error",
		);
		expect(harness.appendEntry).not.toHaveBeenCalled();
		expect(harness.setStatus).toHaveBeenLastCalledWith("npm-run", undefined);
	});
});

describe("npm-run result renderer", () => {
	it("renders the command, output, and successful exit code", async () => {
		const cwd = await createProject();
		const harness = await createHarness(cwd);

		const rendered = harness.renderEntry({
			command: "npm run test",
			output: "Tests passed",
			exitCode: 0,
			killed: false,
			truncated: false,
		});

		expect(rendered).toContain("$ npm run test");
		expect(rendered).toContain("Tests passed");
		expect(rendered).toContain("Exit code 0");
	});

	it("renders truncation, termination, and failure warnings", async () => {
		const cwd = await createProject();
		const harness = await createHarness(cwd);

		const rendered = harness.renderEntry({
			command: "npm run build",
			output: "Partial output",
			exitCode: 1,
			killed: true,
			truncated: true,
		});

		expect(rendered).toContain("Output truncated at 10 MiB.");
		expect(rendered).toContain("Pi terminated the script.");
		expect(rendered).toContain("Exit code 1");
	});
});
