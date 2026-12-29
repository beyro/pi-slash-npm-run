import { expect } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { NpmRunWorld } from "../support/npm-run-world.js";

const { Given, When, Then, After } = createBdd();
let world: NpmRunWorld | undefined;

function currentWorld(): NpmRunWorld {
	if (!world) {
		throw new Error("No npm-run test world exists");
	}
	return world;
}

Given(
	'the current directory contains package.json with scripts {string}, {string}, and {string}',
	async ({}, first: string, second: string, third: string) => {
		world = await NpmRunWorld.create({
			[first]: `node ${first}.js`,
			[second]: `node ${second}.js`,
			[third]: `node ${third}.js`,
		});
	},
);

Given('the current directory contains package.json with a {string} script', async ({}, script: string) => {
	world = await NpmRunWorld.create({
		[script]: "node -e \"console.log('fixture test output')\"",
	});
});

Given('the current directory has no package.json', async ({}) => {
	world = await NpmRunWorld.create();
});

When('I type {string} and press Space', async ({}, command: string) => {
	expect(command).toBe("/npm-run");
	await currentWorld().pressSpace();
});

Then('I see all available npm scripts and their commands', async ({}) => {
	expect(currentWorld().completionItems).toEqual([
		{ value: "dev", label: "dev", description: "node dev.js" },
		{ value: "build", label: "build", description: "node build.js" },
		{ value: "test", label: "test", description: "node test.js" },
	]);
});

When('I type {string}', async ({}, query: string) => {
	await currentWorld().search(query);
});

Then(
	'I see {string} but not {string} or {string}',
	async ({}, visible: string, firstHidden: string, secondHidden: string) => {
		const labels = currentWorld().completionItems.map((item) => item.label);
		expect(labels).toContain(visible);
		expect(labels).not.toContain(firstHidden);
		expect(labels).not.toContain(secondHidden);
	},
);

When('I select {string} from the npm script list', async ({}, script: string) => {
	await currentWorld().select(script);
	expect(currentWorld().lastAppliedLine).toBe(`/npm-run ${script}`);
});

Then('Pi runs {string} in the current directory', async ({}, commandLine: string) => {
	const [command, ...args] = commandLine.split(" ");
	expect(currentWorld().execCalls).toEqual([
		{ command, args, cwd: currentWorld().cwd },
	]);
});

Then('I see the script output and exit status', async ({}) => {
	const rendered = currentWorld().renderLastResult();
	expect(rendered).toContain("fixture test output");
	expect(rendered).toContain("Exit code 0");
});

Then('I see {string}', async ({}, message: string) => {
	expect(currentWorld().notifications.map((notification) => notification.message)).toContain(message);
});

After(async () => {
	await world?.cleanup();
	world = undefined;
});
