import test from "node:test";
import assert from "node:assert/strict";
import { readSourceFile } from "../harness/ast-inspector.mjs";

// Read from package.json instead of pinning a release number: this suite is
// about the four version files agreeing with each other, not about a specific
// version, and a hard-coded value goes stale on every release.
const EXPECTED_VERSION = JSON.parse(readSourceFile("package.json")).version;

test("Tier 1 - Requirement 4: Canonical Version Consistency across all 4 files (R4)", async (t) => {
	await t.test(`4.1: package.json defines the project version (${EXPECTED_VERSION})`, () => {
		const pkgRaw = readSourceFile("package.json");
		const pkg = JSON.parse(pkgRaw);
		assert.equal(pkg.version, EXPECTED_VERSION, `package.json version must be ${EXPECTED_VERSION}`);
	});

	await t.test(
		`4.2: src-tauri/tauri.conf.json defines the same version (${EXPECTED_VERSION})`,
		() => {
			const tauriRaw = readSourceFile("src-tauri/tauri.conf.json");
			const conf = JSON.parse(tauriRaw);
			assert.equal(
				conf.version,
				EXPECTED_VERSION,
				`tauri.conf.json version must be ${EXPECTED_VERSION}`
			);
		}
	);

	await t.test(`4.3: src-tauri/Cargo.toml defines the same version (${EXPECTED_VERSION})`, () => {
		const cargoToml = readSourceFile("src-tauri/Cargo.toml");
		const match = cargoToml.match(/^version\s*=\s*"([^"]+)"/m);
		assert.ok(match, "Cargo.toml must have a version field in [package]");
		assert.equal(match[1], EXPECTED_VERSION, `Cargo.toml version must be ${EXPECTED_VERSION}`);
	});

	await t.test(`4.4: src-tauri/Cargo.lock tracks package 'yuki' at ${EXPECTED_VERSION}`, () => {
		const cargoLock = readSourceFile("src-tauri/Cargo.lock");
		const lockMatch = cargoLock.match(
			/\[\[package\]\]\r?\nname\s*=\s*"(?:yuki|bloom)"\r?\nversion\s*=\s*"([^"]+)"/
		);
		assert.ok(lockMatch, "Cargo.lock must have a [[package]] entry for yuki or bloom");
		assert.equal(
			lockMatch[1],
			EXPECTED_VERSION,
			`Cargo.lock yuki package version must be ${EXPECTED_VERSION}`
		);
	});

	await t.test("4.5: All 4 canonical version files have 100% synchronized version strings", () => {
		const pkg = JSON.parse(readSourceFile("package.json")).version;
		const tauri = JSON.parse(readSourceFile("src-tauri/tauri.conf.json")).version;
		const tomlMatch = readSourceFile("src-tauri/Cargo.toml").match(/^version\s*=\s*"([^"]+)"/m);
		const lockMatch = readSourceFile("src-tauri/Cargo.lock").match(
			/\[\[package\]\]\r?\nname\s*=\s*"(?:yuki|bloom)"\r?\nversion\s*=\s*"([^"]+)"/
		);

		const versions = [pkg, tauri, tomlMatch?.[1], lockMatch?.[1]];
		assert.ok(
			versions.every((v) => v === EXPECTED_VERSION),
			`All files must strictly match ${EXPECTED_VERSION}`
		);
	});
});
