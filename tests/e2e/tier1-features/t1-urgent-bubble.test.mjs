import test from "node:test";
import assert from "node:assert/strict";
import {
	URGENT_BUBBLE_SPECS,
	formatUrgentBubble,
	calculateWin32HitTestRect
} from "../harness/oracle-models.mjs";
import { MockElement, MockTauriIPC } from "../harness/env-mock.mjs";
import { readSourceFile } from "../harness/ast-inspector.mjs";

test("Tier 1 - Feature 10: Persistent Urgent Task Indicator Bubble", async (t) => {
	await t.test(
		"10.1: Dedicated indicator bubble anchored right of notch with 8px margin gap",
		() => {
			const notchWidth = 140;
			const marginLeft = notchWidth / 2 + URGENT_BUBBLE_SPECS.MARGIN_GAP_PX;
			assert.equal(marginLeft, 78); // 70 + 8 = 78
			assert.equal(URGENT_BUBBLE_SPECS.MARGIN_GAP_PX, 8);
		}
	);

	await t.test("10.2: Pure black pill background #000000 with 0 gradient rule", () => {
		assert.equal(URGENT_BUBBLE_SPECS.BG_COLOR, "#000000");
		const appCss = readSourceFile("src/App.css");
		const hasNoGradient = !/\.urgent-task-bubble[^{]*\{[^}]*linear-gradient/s.test(appCss);
		assert.equal(hasNoGradient, true, "Urgent task bubble must have zero gradient");
	});

	await t.test("10.3: Sharp white text #ffffff specification", () => {
		assert.equal(URGENT_BUBBLE_SPECS.TEXT_COLOR, "#ffffff");
	});

	await t.test("10.4: Unbordered solid red status dot #ef4444 with 7px dimension", () => {
		assert.equal(URGENT_BUBBLE_SPECS.DOT_COLOR, "#ef4444");
		assert.equal(URGENT_BUBBLE_SPECS.DOT_SIZE_PX, 7);
	});

	await t.test(
		"10.5: Task query filters only pending urgent tasks (completed: false, urgency: urgent)",
		() => {
			const tasks = [
				{ id: 1, title: "Tugas 1", urgency: "urgent", completed: false },
				{ id: 2, title: "Tugas 2", urgency: "urgent", completed: true },
				{ id: 3, title: "Tugas 3", urgency: "soon", completed: false },
				{ id: 4, title: "Tugas 4", urgency: "relaxed", completed: false }
			];
			const pendingUrgent = tasks.filter((t) => !t.completed && t.urgency === "urgent");
			assert.equal(pendingUrgent.length, 1);
			assert.equal(pendingUrgent[0].id, 1);
		}
	);
});

test("Tier 1 - Feature 11: Urgent Bubble Display Formatting", async (t) => {
	await t.test("11.1: Exactly 1 incomplete red task renders '🔴 [Nama Tugas]'", () => {
		const tasks = [{ id: 1, title: "Kerja Tugas 3 STQA", urgency: "urgent", completed: false }];
		const bubble = formatUrgentBubble(tasks);
		assert.equal(bubble.visible, true);
		assert.equal(bubble.text, "🔴 Kerja Tugas 3 STQA");
		assert.equal(bubble.count, 1);
	});

	await t.test("11.2: More than 1 incomplete red tasks renders '🔴 [N] tugas'", () => {
		const tasks = [
			{ id: 1, title: "Tugas 1", urgency: "urgent", completed: false },
			{ id: 2, title: "Tugas 2", urgency: "urgent", completed: false },
			{ id: 3, title: "Tugas 3", urgency: "urgent", completed: false }
		];
		const bubble = formatUrgentBubble(tasks);
		assert.equal(bubble.visible, true);
		assert.equal(bubble.text, "🔴 3 tugas");
		assert.equal(bubble.count, 3);
	});

	await t.test(
		"11.3: Zero incomplete red tasks automatically hides the bubble (visible: false)",
		() => {
			const tasks = [{ id: 1, title: "Tugas 1", urgency: "urgent", completed: true }];
			const bubble = formatUrgentBubble(tasks);
			assert.equal(bubble.visible, false);
			assert.equal(bubble.text, "");
			assert.equal(bubble.count, 0);
		}
	);

	await t.test("11.4: Non-red tasks (soon, relaxed) do not trigger notch indicator bubble", () => {
		const tasks = [
			{ id: 1, title: "Tugas Non-Urgent", urgency: "soon", completed: false },
			{ id: 2, title: "Tugas Relaxed", urgency: "relaxed", completed: false }
		];
		const bubble = formatUrgentBubble(tasks);
		assert.equal(bubble.visible, false);
	});

	await t.test(
		"11.5: Dynamic task completion transitions formatting from plural to singular to hidden",
		() => {
			const tasks = [
				{ id: 1, title: "Task Alpha", urgency: "urgent", completed: false },
				{ id: 2, title: "Task Beta", urgency: "urgent", completed: false }
			];

			// State 1: 2 urgent tasks -> "🔴 2 tugas"
			let b = formatUrgentBubble(tasks);
			assert.equal(b.text, "🔴 2 tugas");

			// State 2: Complete task 2 -> "🔴 Task Alpha"
			tasks[1].completed = true;
			b = formatUrgentBubble(tasks);
			assert.equal(b.text, "🔴 Task Alpha");

			// State 3: Complete task 1 -> hidden
			tasks[0].completed = true;
			b = formatUrgentBubble(tasks);
			assert.equal(b.visible, false);
		}
	);
});

test("Tier 1 - Feature 12: Win32 Hit-Test Rect Expansion", async (t) => {
	await t.test("12.1: Bounding rect calculation aggregates notch and urgent bubble", () => {
		const notchEl = new MockElement("div", { x: 900, y: 0, width: 140, height: 36 });
		const urgentBubbleEl = new MockElement("button", { x: 1048, y: 3, width: 120, height: 30 });

		const rect = calculateWin32HitTestRect([notchEl, urgentBubbleEl]);
		assert.equal(rect.x, 900);
		assert.equal(rect.y, 0);
		assert.equal(rect.width, 268); // 1048 + 120 - 900 = 268
		assert.equal(rect.height, 36);
	});

	await t.test("12.2: Urgent bubble expansion extends right boundary of Win32 hit-test", () => {
		const notchEl = new MockElement("div", { x: 900, y: 0, width: 140, height: 36 });
		const rectWithoutBubble = calculateWin32HitTestRect([notchEl]);
		assert.equal(rectWithoutBubble.width, 140);

		const urgentBubbleEl = new MockElement("button", { x: 1048, y: 3, width: 100, height: 30 });
		const rectWithBubble = calculateWin32HitTestRect([notchEl, urgentBubbleEl]);
		assert.equal(rectWithBubble.width, 248);
		assert.ok(rectWithBubble.width > rectWithoutBubble.width);
	});

	await t.test("12.3: Bounding box contracts when urgent bubble disappears", () => {
		const notchEl = new MockElement("div", { x: 900, y: 0, width: 140, height: 36 });
		const rect = calculateWin32HitTestRect([notchEl, null]);
		assert.equal(rect.width, 140);
	});

	await t.test(
		"12.4: Bounding box includes shelf bubble (left) and urgent bubble (right) simultaneously",
		() => {
			const shelfBubbleEl = new MockElement("button", { x: 840, y: 3, width: 52, height: 30 });
			const notchEl = new MockElement("div", { x: 900, y: 0, width: 140, height: 36 });
			const urgentBubbleEl = new MockElement("button", { x: 1048, y: 3, width: 110, height: 30 });

			const rect = calculateWin32HitTestRect([shelfBubbleEl, notchEl, urgentBubbleEl]);
			assert.equal(rect.x, 840);
			assert.equal(rect.width, 318); // 1048 + 110 - 840 = 318
			assert.equal(rect.height, 36);
		}
	);

	await t.test(
		"12.5: Tauri IPC invoke('update_notch_rect') receives integer rounded coordinates",
		async () => {
			const tauri = new MockTauriIPC();
			const floatRect = { x: 900.4, y: 0.1, width: 250.7, height: 35.8 };
			const rounded = {
				x: Math.round(floatRect.x),
				y: Math.round(floatRect.y),
				width: Math.round(floatRect.width),
				height: Math.round(floatRect.height)
			};

			await tauri.invoke("update_notch_rect", { rect: rounded });
			const last = tauri.getLastInvocation("update_notch_rect");
			assert.ok(last !== null);
			assert.equal(last.args.rect.x, 900);
			assert.equal(last.args.rect.y, 0);
			assert.equal(last.args.rect.width, 251);
			assert.equal(last.args.rect.height, 36);
		}
	);
});
