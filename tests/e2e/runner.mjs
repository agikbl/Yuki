#!/usr/bin/env node

/**
 * Unified CLI Test Runner for YUKI E2E Test Suite.
 * Runs all 4 test tiers and produces structured reporting.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const TEST_DIR = path.resolve("tests/e2e");

const TIERS = [
	{ id: "Tier 1", name: "Feature Coverage", dir: "tier1-features" },
	{ id: "Tier 2", name: "Boundaries & Corner Cases", dir: "tier2-boundaries" },
	{ id: "Tier 3", name: "Cross-Feature Combinations", dir: "tier3-combinations" },
	{ id: "Tier 4", name: "Real-World Application Scenarios", dir: "tier4-scenarios" }
];

function getTestFiles(tierDir) {
	const fullDir = path.join(TEST_DIR, tierDir);
	if (!fs.existsSync(fullDir)) return [];
	return fs
		.readdirSync(fullDir)
		.filter((f) => f.endsWith(".test.mjs"))
		.sort()
		.map((f) => path.join(fullDir, f));
}

async function runTestFile(filePath) {
	return new Promise((resolve) => {
		const startTime = Date.now();
		const child = spawn(process.execPath, ["--test", filePath], {
			stdio: ["inherit", "pipe", "pipe"],
			env: process.env
		});

		let stdout = "";
		let stderr = "";

		child.stdout.on("data", (chunk) => {
			stdout += chunk.toString();
		});
		child.stderr.on("data", (chunk) => {
			stderr += chunk.toString();
		});

		child.on("close", (code) => {
			const durationMs = Date.now() - startTime;
			const passMatches = (stdout.match(/ok \d+/g) || []).length;
			const failMatches = (stdout.match(/not ok \d+/g) || []).length;

			resolve({
				file: path.relative(".", filePath),
				code,
				durationMs,
				passed: code === 0,
				subtestsPassed: passMatches,
				subtestsFailed: failMatches,
				stdout,
				stderr
			});
		});
	});
}

async function main() {
	const args = process.argv.slice(2);
	const tierFilter = args.find((a) => a.startsWith("--tier="))?.split("=")[1];
	const jsonOutput = args.includes("--json");

	const startTime = Date.now();
	console.log("================================================================================");
	console.log("            YUKI COMPANION — 4-TIER E2E TEST RUNNER                             ");
	console.log("================================================================================");
	console.log(`Node.js Version : ${process.version}`);
	console.log(`Working Dir     : ${process.cwd()}`);
	console.log(
		`Execution Mode  : ${tierFilter ? `Single Tier (${tierFilter})` : "All Tiers (1-4)"}`
	);
	console.log("--------------------------------------------------------------------------------\n");

	const results = [];
	let totalFiles = 0;
	let passedFiles = 0;
	let totalSubtestsPassed = 0;
	let totalSubtestsFailed = 0;

	for (const tier of TIERS) {
		if (tierFilter && !tier.id.toLowerCase().includes(tierFilter.toLowerCase())) {
			continue;
		}

		console.log(`\x1b[1m\x1b[36m▶ [${tier.id}: ${tier.name}]\x1b[0m`);
		const files = getTestFiles(tier.dir);

		for (const file of files) {
			totalFiles++;
			const res = await runTestFile(file);
			results.push({ ...res, tier: tier.id });

			totalSubtestsPassed += res.subtestsPassed;
			totalSubtestsFailed += res.subtestsFailed;

			if (res.passed) {
				passedFiles++;
				console.log(
					`  \x1b[32m✔ PASS\x1b[0m ${path.basename(file).padEnd(38)} ` +
						`(${res.subtestsPassed} checks, ${res.durationMs}ms)`
				);
			} else {
				console.log(
					`  \x1b[31m✖ FAIL\x1b[0m ${path.basename(file).padEnd(38)} ` +
						`(${res.subtestsFailed} failed, ${res.durationMs}ms)`
				);
				if (res.stderr) console.error(`    ${res.stderr.trim()}`);
			}
		}
		console.log();
	}

	const totalDurationMs = Date.now() - startTime;

	console.log("================================================================================");
	console.log("                             TEST RUN SUMMARY                                   ");
	console.log("================================================================================");
	console.log(`Suites Executed : ${totalFiles}`);
	console.log(`Suites Passed   : ${passedFiles} / ${totalFiles}`);
	console.log(`Checks Passed   : ${totalSubtestsPassed}`);
	console.log(`Checks Failed   : ${totalSubtestsFailed}`);
	console.log(`Total Duration  : ${totalDurationMs}ms`);
	console.log("--------------------------------------------------------------------------------");

	if (passedFiles === totalFiles && totalSubtestsFailed === 0) {
		console.log(
			"\x1b[1m\x1b[32m✔ ALL E2E REQUIREMENTS VERIFIED SUCCESSFULLY (0 FAILURES)\x1b[0m\n"
		);
	} else {
		console.log("\x1b[1m\x1b[31m✖ TEST FAILURES DETECTED IN SUITE\x1b[0m\n");
	}

	if (jsonOutput) {
		const summary = {
			timestamp: new Date().toISOString(),
			durationMs: totalDurationMs,
			totalFiles,
			passedFiles,
			totalSubtestsPassed,
			totalSubtestsFailed,
			results: results.map((r) => ({
				tier: r.tier,
				file: r.file,
				passed: r.passed,
				checks: r.subtestsPassed,
				failed: r.subtestsFailed,
				durationMs: r.durationMs
			}))
		};
		fs.writeFileSync(path.join(TEST_DIR, "report.json"), JSON.stringify(summary, null, 2));
		console.log(`Structured JSON report written to: ${path.join(TEST_DIR, "report.json")}`);
	}

	process.exit(passedFiles === totalFiles && totalSubtestsFailed === 0 ? 0 : 1);
}

main().catch((err) => {
	console.error("Fatal runner error:", err);
	process.exit(1);
});
