import test from "node:test";
import assert from "node:assert/strict";
import {
	calculateDynamicNotchWidth,
	calculateDynamicNotchHeight,
	evaluateMascotContext,
	formatUrgentBubble,
	calculateWin32HitTestRect,
	migrateScheduledTasks,
	getLocalDateString
} from "../harness/oracle-models.mjs";
import { setupTestEnvironment, MockElement } from "../harness/env-mock.mjs";

test("Tier 4 - Real-World Scenario 1: College Student Full Study Session ('Nugas' Flow)", async (t) => {
	const { storage, tauri, customWindow } = setupTestEnvironment();

	// 1. Student starts 25-minute Pomodoro timer
	let timerSeconds = 1500;
	let isTimerRunning = true;
	let mascotContext = evaluateMascotContext({ isTimerRunning, timerSeconds });
	assert.equal(mascotContext.active, true);
	assert.equal(
		mascotContext.mood,
		"focus",
		"Mascot displays focus companion state during Pomodoro"
	);

	// 2. Student opens Calendar Split View
	let bloomMode = "calendar";
	let notchWidth = calculateDynamicNotchWidth({ bloomMode });
	let notchHeight = calculateDynamicNotchHeight({ bloomMode, calendarMonthRows: 5 });
	assert.equal(notchWidth, 480);
	assert.equal(notchHeight, 273);

	// 3. Student schedules a deadline for tomorrow (2026-11-04)
	const scheduledTasks = [
		{ id: 1, text: "Laporan Praktikum Jarkom", date: "2026-11-04", completed: false }
	];
	storage.setItem("yuki_scheduled_tasks", JSON.stringify(scheduledTasks));

	// 4. Student toggles to Stopwatch to measure benchmark
	let activeTimerTab = "stopwatch";
	let stopwatchElapsed = 12500; // 12.5 seconds
	assert.equal(activeTimerTab, "stopwatch");
	assert.ok(stopwatchElapsed > 0);

	// 5. Midnight arrives (simulated as 2026-11-04)
	let today = "2026-11-04";
	let dailyTasks = [];
	const migration = migrateScheduledTasks(scheduledTasks, dailyTasks, today);
	assert.equal(migration.activatedCount, 1);
	assert.equal(migration.updatedDaily[0].text, "Laporan Praktikum Jarkom");
	storage.setItem("yuki_todo_tasks", JSON.stringify(migration.updatedDaily));

	// 6. Urgent task arrives in academic tracker
	const academicTasks = [
		{ id: 101, title: "Kerja Tugas 3: AST & Static Analysis", urgency: "urgent", completed: false }
	];
	const urgentBubble = formatUrgentBubble(academicTasks);
	assert.equal(urgentBubble.visible, true);
	assert.equal(urgentBubble.text, "🔴 Kerja Tugas 3: AST & Static Analysis");

	// 7. Student completes urgent task
	academicTasks[0].completed = true;
	const dissolvedBubble = formatUrgentBubble(academicTasks);
	assert.equal(dissolvedBubble.visible, false);
});

test("Tier 4 - Real-World Scenario 2: Music Listening & Rhythmic Groove Session Flow", async (t) => {
	// 1. Playback starts on Spotify without lyrics
	let mediaInfo = { has_media: true, is_playing: true, title: "After Hours" };
	let isLyricsPinned = false;
	let ctx = evaluateMascotContext({ mediaInfo, isLyricsPinned });
	assert.equal(ctx.active, true);
	assert.equal(ctx.mood, "singing", "Mascot displays mouthless singing animation");

	// 2. Dynamic notch expands horizontally to 204px at constant 36px height
	let width = calculateDynamicNotchWidth({ bloomMode: "status", mascotEyeActive: true });
	let height = calculateDynamicNotchHeight({ bloomMode: "status" });
	assert.equal(width, 204);
	assert.equal(height, 36);

	// 3. User pins lyrics -> notch shifts to lyrics mode, singing mascot yields
	isLyricsPinned = true;
	ctx = evaluateMascotContext({ mediaInfo, isLyricsPinned });
	assert.equal(ctx.active, false, "Singing mascot yields when lyrics mode is pinned");

	// 4. User unpins lyrics -> singing mascot resumes
	isLyricsPinned = false;
	ctx = evaluateMascotContext({ mediaInfo, isLyricsPinned });
	assert.equal(ctx.active, true);
	assert.equal(ctx.mood, "singing");

	// 5. Playback pauses -> restores normal idle clock (140px)
	mediaInfo.is_playing = false;
	ctx = evaluateMascotContext({ mediaInfo, isLyricsPinned });
	assert.equal(ctx.active, false);
	width = calculateDynamicNotchWidth({ bloomMode: "status", mascotEyeActive: false });
	assert.equal(width, 140);
});

test("Tier 4 - Real-World Scenario 3: Multi-Day Academic Planning & Future Task Migration Flow", async (t) => {
	const { storage } = setupTestEnvironment();

	// 1. Student opens Calendar and plans 3 assignments
	const futureSchedule = [
		{ id: 1, text: "Tugas 1: Normalisasi DB", date: "2026-11-04", completed: false },
		{ id: 2, text: "Tugas 2: Subnetting", date: "2026-11-06", completed: false },
		{ id: 3, text: "Tugas 3: Final Project", date: "2026-12-01", completed: false }
	];
	storage.setItem("yuki_scheduled_tasks", JSON.stringify(futureSchedule));

	// 2. Day 1: Date is 2026-11-03 -> 0 tasks activated
	let result = migrateScheduledTasks(futureSchedule, [], "2026-11-03");
	assert.equal(result.activatedCount, 0);
	assert.equal(result.updatedScheduled.length, 3);

	// 3. Day 2: Date is 2026-11-04 -> Tugas 1 activates
	result = migrateScheduledTasks(result.updatedScheduled, result.updatedDaily, "2026-11-04");
	assert.equal(result.activatedCount, 1);
	assert.equal(result.updatedDaily.length, 1);
	assert.equal(result.updatedDaily[0].text, "Tugas 1: Normalisasi DB");
	assert.equal(result.updatedScheduled.length, 2);

	// 4. Day 3: Date is 2026-11-06 -> Tugas 2 activates
	result = migrateScheduledTasks(result.updatedScheduled, result.updatedDaily, "2026-11-06");
	assert.equal(result.activatedCount, 1);
	assert.equal(result.updatedDaily.length, 2);
	assert.equal(result.updatedDaily[1].text, "Tugas 2: Subnetting");
	assert.equal(result.updatedScheduled.length, 1);
});

test("Tier 4 - Real-World Scenario 4: Urgent Task Crisis Management Flow", async (t) => {
	let tasks = [];

	// State 0: 0 tasks -> hidden
	let bubble = formatUrgentBubble(tasks);
	assert.equal(bubble.visible, false);

	// State 1: 1 urgent task added -> "🔴 Submit Paper"
	tasks.push({ id: 1, title: "Submit Paper", urgency: "urgent", completed: false });
	bubble = formatUrgentBubble(tasks);
	assert.equal(bubble.visible, true);
	assert.equal(bubble.text, "🔴 Submit Paper");

	// State 2: 2nd urgent task added -> "🔴 2 tugas"
	tasks.push({ id: 2, title: "Fix Bug in Production", urgency: "urgent", completed: false });
	bubble = formatUrgentBubble(tasks);
	assert.equal(bubble.text, "🔴 2 tugas");

	// State 3: 3rd urgent task added -> "🔴 3 tugas"
	tasks.push({ id: 3, title: "Prepare Presentation Slides", urgency: "urgent", completed: false });
	bubble = formatUrgentBubble(tasks);
	assert.equal(bubble.text, "🔴 3 tugas");

	// State 4: Complete task 2 -> "🔴 2 tugas"
	tasks[1].completed = true;
	bubble = formatUrgentBubble(tasks);
	assert.equal(bubble.text, "🔴 2 tugas");

	// State 5: Complete task 1 -> "🔴 Prepare Presentation Slides"
	tasks[0].completed = true;
	bubble = formatUrgentBubble(tasks);
	assert.equal(bubble.text, "🔴 Prepare Presentation Slides");

	// State 6: Complete task 3 -> hidden
	tasks[2].completed = true;
	bubble = formatUrgentBubble(tasks);
	assert.equal(bubble.visible, false);
});

test("Tier 4 - Real-World Scenario 5: Notch State Transitions & Dynamic Win32 Geometry Flow", async (t) => {
	// 1. Initial resting notch
	const notchEl = new MockElement("div", { x: 890, y: 0, width: 140, height: 36 });
	let rect = calculateWin32HitTestRect([notchEl]);
	assert.equal(rect.x, 890);
	assert.equal(rect.width, 140);

	// 2. Autonomous mascot activates -> width expands to 204px
	notchEl.setRect(858, 0, 204, 36);
	rect = calculateWin32HitTestRect([notchEl]);
	assert.equal(rect.x, 858);
	assert.equal(rect.width, 204);

	// 3. Left Shelf item added -> Shelf bubble rendered on left
	const shelfBubbleEl = new MockElement("button", { x: 806, y: 3, width: 44, height: 30 });
	rect = calculateWin32HitTestRect([shelfBubbleEl, notchEl]);
	assert.equal(rect.x, 806);
	assert.equal(rect.width, 256); // 858 + 204 - 806 = 1062 - 806 = 256

	// 4. Urgent task arrives -> Urgent bubble rendered on right
	const urgentBubbleEl = new MockElement("button", { x: 1070, y: 3, width: 120, height: 30 });
	rect = calculateWin32HitTestRect([shelfBubbleEl, notchEl, urgentBubbleEl]);
	assert.equal(rect.x, 806);
	assert.equal(rect.width, 384); // 1070 + 120 - 806 = 1190 - 806 = 384

	// 5. Student double-clicks mascot -> returns to 140px, shelf and urgent bubbles re-anchor
	notchEl.setRect(890, 0, 140, 36);
	shelfBubbleEl.setRect(838, 3, 44, 30);
	urgentBubbleEl.setRect(1038, 3, 120, 30);
	rect = calculateWin32HitTestRect([shelfBubbleEl, notchEl, urgentBubbleEl]);
	assert.equal(rect.x, 838);
	assert.equal(rect.width, 320); // 1038 + 120 - 838 = 1158 - 838 = 320
});
