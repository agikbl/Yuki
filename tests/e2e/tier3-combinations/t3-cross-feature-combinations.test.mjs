import test from "node:test";
import assert from "node:assert/strict";
import {
	calculateDynamicNotchWidth,
	calculateDynamicNotchHeight,
	evaluateMascotContext,
	formatUrgentBubble,
	calculateWin32HitTestRect,
	migrateScheduledTasks
} from "../harness/oracle-models.mjs";
import { MockElement } from "../harness/env-mock.mjs";

test("Tier 3 - Cross-Feature Combinations & State Interactions", async (t) => {
	await t.test("3.1: Mascot Singing (R1) + Urgent Task Bubble (R3) active concurrently", () => {
		// R1: Music without lyrics triggers singing mascot
		const mascotCtx = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: true, title: "Groove" },
			isLyricsPinned: false
		});
		assert.equal(mascotCtx.active, true);
		assert.equal(mascotCtx.mood, "singing");

		// Dynamic width expands to 204px
		const notchWidth = calculateDynamicNotchWidth({ bloomMode: "status", mascotEyeActive: true });
		assert.equal(notchWidth, 204);

		// R3: Urgent bubble with 1 task
		const urgentTasks = [
			{ id: 1, title: "Laporan Praktikum", urgency: "urgent", completed: false }
		];
		const urgentBubble = formatUrgentBubble(urgentTasks);
		assert.equal(urgentBubble.visible, true);
		assert.equal(urgentBubble.text, "🔴 Laporan Praktikum");

		// Anchor calculation for urgent bubble with expanded mascot notch
		const urgentMarginLeft = notchWidth / 2 + 8; // 102 + 8 = 110
		assert.equal(urgentMarginLeft, 110);

		// Win32 hit-test bounding rect combines both
		const notchEl = new MockElement("div", { x: 858, y: 0, width: 204, height: 36 });
		const bubbleEl = new MockElement("button", { x: 1070, y: 3, width: 150, height: 30 });
		const rect = calculateWin32HitTestRect([notchEl, bubbleEl]);
		assert.equal(rect.x, 858);
		assert.equal(rect.width, 362); // 1070 + 150 - 858 = 362
	});

	await t.test(
		"3.2: Interactive Calendar Split View (R2) + Stopwatch (R2) + Urgent Bubble (R3)",
		() => {
			// Calendar view width 480px
			const calWidth = calculateDynamicNotchWidth({ bloomMode: "calendar" });
			const calHeight = calculateDynamicNotchHeight({
				bloomMode: "calendar",
				calendarMonthRows: 5
			});
			assert.equal(calWidth, 480);
			assert.equal(calHeight, 273);

			// Stopwatch active at 25 seconds
			let stopwatch = { isRunning: true, elapsedMs: 25000 };
			assert.equal(stopwatch.isRunning, true);

			// Urgent bubble with 3 tasks
			const tasks = [
				{ id: 1, title: "T1", urgency: "urgent", completed: false },
				{ id: 2, title: "T2", urgency: "urgent", completed: false },
				{ id: 3, title: "T3", urgency: "urgent", completed: false }
			];
			const bubble = formatUrgentBubble(tasks);
			assert.equal(bubble.text, "🔴 3 tugas");

			// Urgent bubble anchored relative to 480px calendar notch: 480/2 + 8 = 248
			const marginLeft = calWidth / 2 + 8;
			assert.equal(marginLeft, 248);

			// Hit-test bounding rect covers expanded calendar height (273px) and width
			const calEl = new MockElement("div", { x: 720, y: 0, width: 480, height: 273 });
			const bubbleEl = new MockElement("button", { x: 1208, y: 3, width: 90, height: 30 });
			const rect = calculateWin32HitTestRect([calEl, bubbleEl]);
			assert.equal(rect.x, 720);
			assert.equal(rect.height, 273);
			assert.equal(rect.width, 578); // 1208 + 90 - 720 = 578
		}
	);

	await t.test(
		"3.3: Scheduled Task Auto-Activation (R2) + Urgent Task Tracking (R3) synchronization",
		() => {
			const today = "2026-11-03";
			const scheduled = [{ id: 1, text: "Tugas Mandiri 1", date: "2026-11-03", completed: false }];
			const daily = [];
			const academicTasks = [{ id: 10, title: "STQA Quiz", urgency: "urgent", completed: false }];

			// Migration runs
			const migration = migrateScheduledTasks(scheduled, daily, today);
			assert.equal(migration.activatedCount, 1);
			assert.equal(migration.updatedDaily.length, 1);

			// Urgent bubble evaluates independently
			const bubble = formatUrgentBubble(academicTasks);
			assert.equal(bubble.text, "🔴 STQA Quiz");

			// Complete academic urgent task
			academicTasks[0].completed = true;
			const updatedBubble = formatUrgentBubble(academicTasks);
			assert.equal(updatedBubble.visible, false);
			// Daily task remains unaffected
			assert.equal(migration.updatedDaily.length, 1);
		}
	);

	await t.test("3.4: Mascot Double-Click Dismissal (R1) with Urgent Bubble visible (R3)", () => {
		let mascotActive = true;
		let width = calculateDynamicNotchWidth({ bloomMode: "status", mascotEyeActive: mascotActive });
		assert.equal(width, 204);

		const urgentTasks = [{ id: 1, title: "Tugas", urgency: "urgent", completed: false }];
		assert.equal(formatUrgentBubble(urgentTasks).visible, true);

		// User double-clicks mascot eye -> dismiss
		mascotActive = false;
		width = calculateDynamicNotchWidth({ bloomMode: "status", mascotEyeActive: mascotActive });
		assert.equal(width, 140, "Collapses back to 140px");

		// Urgent bubble margin adjusts from 110px to 78px
		const newMarginLeft = width / 2 + 8;
		assert.equal(newMarginLeft, 78);
	});

	await t.test(
		"3.5: Multi-Element Notch Bounds (Left Shelf + Center Mascot Notch + Right Urgent Bubble)",
		() => {
			const shelfEl = new MockElement("button", { x: 800, y: 3, width: 44, height: 30 });
			const notchEl = new MockElement("div", { x: 852, y: 0, width: 204, height: 36 });
			const urgentEl = new MockElement("button", { x: 1064, y: 3, width: 120, height: 30 });

			const rect = calculateWin32HitTestRect([shelfEl, notchEl, urgentEl]);
			assert.equal(rect.x, 800);
			assert.equal(rect.y, 0);
			assert.equal(rect.width, 384); // 1064 + 120 - 800 = 1184 - 800 = 384
			assert.equal(rect.height, 36);
		}
	);

	await t.test("3.6: Study Focus Pomodoro (R1) + Date Agenda Task Creation (R2)", () => {
		// Pomodoro active -> focus mascot
		const context = evaluateMascotContext({ isTimerRunning: true, timerSeconds: 1400 });
		assert.equal(context.mood, "focus");

		// Add task for tomorrow
		const scheduled = [];
		scheduled.push({ id: 1, text: "Selesaikan Bab 3", date: "2026-11-04", completed: false });
		assert.equal(scheduled.length, 1);

		// Context remains focus
		const preservedContext = evaluateMascotContext({ isTimerRunning: true, timerSeconds: 1390 });
		assert.equal(preservedContext.mood, "focus");
	});

	await t.test("3.7: Lyrics Pinned Toggle (R1) + Urgent Task Arrival (R3)", () => {
		// 1. Music playing with lyrics pinned -> lyrics view (no mascot singing)
		let ctx = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: true, title: "Lofi" },
			isLyricsPinned: true
		});
		assert.equal(ctx.active, false);

		// 2. Urgent task arrives
		const urgentTasks = [{ id: 1, title: "Deadline Segera!", urgency: "urgent", completed: false }];
		let bubble = formatUrgentBubble(urgentTasks);
		assert.equal(bubble.visible, true);
		assert.equal(bubble.text, "🔴 Deadline Segera!");

		// 3. User unpins lyrics -> mascot singing activates, urgent bubble remains visible
		ctx = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: true, title: "Lofi" },
			isLyricsPinned: false
		});
		assert.equal(ctx.active, true);
		assert.equal(ctx.mood, "singing");
		assert.equal(formatUrgentBubble(urgentTasks).visible, true);
	});
});
