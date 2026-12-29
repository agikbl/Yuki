import test from "node:test";
import assert from "node:assert/strict";
import { readSourceFile, verifyPreservedModules } from "../harness/ast-inspector.mjs";

test("Tier 1 - Feature 13: Scope Preservation & Unrelated Module Integrity", async (t) => {
	const fileAudits = verifyPreservedModules();

	await t.test("13.1: Dock.tsx exists and retains bottom taskbar replacement structure", () => {
		assert.equal(fileAudits["src/Dock.tsx"], true);
		const content = readSourceFile("src/Dock.tsx");
		assert.ok(
			content.includes("export function Dock") ||
				content.includes("export const Dock") ||
				content.includes("Dock")
		);
		assert.ok(content.includes("dockApps") || content.includes("dock"));
	});

	await t.test(
		"13.2: ShelfPanel.tsx and ShelfGulpCanvas.tsx preserved without modifications",
		() => {
			assert.equal(fileAudits["src/components/nusa/ShelfPanel.tsx"], true);
			assert.equal(fileAudits["src/components/nusa/ShelfGulpCanvas.tsx"], true);
			const shelfContent = readSourceFile("src/components/nusa/ShelfPanel.tsx");
			assert.ok(shelfContent.includes("ShelfPanel"));
		}
	);

	await t.test("13.3: WaterReminder.tsx module preserved intact", () => {
		assert.equal(fileAudits["src/components/nusa/WaterReminder.tsx"], true);
		const waterContent = readSourceFile("src/components/nusa/WaterReminder.tsx");
		assert.ok(waterContent.includes("WaterReminder") || waterContent.includes("water"));
	});

	await t.test("13.4: FileConverter.tsx utility preserved intact", () => {
		assert.equal(fileAudits["src/components/nusa/FileConverter.tsx"], true);
		const converterContent = readSourceFile("src/components/nusa/FileConverter.tsx");
		assert.ok(converterContent.includes("FileConverter"));
	});

	await t.test("13.5: QuickPanel.css and QuickPanel components preserved", () => {
		assert.equal(fileAudits["src/components/QuickPanel.css"], true);
	});

	await t.test("13.6: Overlay.tsx fullscreen HUD preserved intact", () => {
		assert.equal(fileAudits["src/Overlay.tsx"], true);
		const overlayContent = readSourceFile("src/Overlay.tsx");
		assert.ok(overlayContent.includes("Overlay"));
	});

	await t.test("13.7: Settings.tsx Mica settings window preserved intact", () => {
		assert.equal(fileAudits["src/Settings.tsx"], true);
		const settingsContent = readSourceFile("src/Settings.tsx");
		assert.ok(settingsContent.includes("Settings"));
	});
});
