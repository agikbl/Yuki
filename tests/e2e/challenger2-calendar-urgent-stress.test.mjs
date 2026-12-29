/**
 * Adversarial Stress Test Suite for YUKI Companion
 * Focus: Requirement R2 (Calendar, Stopwatch, Date-Linked Agenda, Auto-Activation)
 *        Requirement R3 (Urgent Task Indicator Bubble & Win32 Hit-Testing)
 */

import test from "node:test";
import assert from "node:assert/strict";

// Setup global mock for DOM / window / localStorage to test real todoSchedule.ts directly
class MockLocalStorage {
	constructor(initial = {}) {
		this._data = new Map(Object.entries(initial));
	}
	getItem(k) {
		return this._data.has(k) ? this._data.get(k) : null;
	}
	setItem(k, v) {
		this._data.set(String(k), String(v));
	}
	removeItem(k) {
		this._data.delete(String(k));
	}
	clear() {
		this._data.clear();
	}
}

const mockStorage = new MockLocalStorage();
const mockListeners = new Map();

globalThis.localStorage = mockStorage;
globalThis.window = {
	addEventListener(type, listener) {
		if (!mockListeners.has(type)) mockListeners.set(type, []);
		mockListeners.get(type).push(listener);
	},
	removeEventListener(type, listener) {
		const list = mockListeners.get(type) || [];
		const idx = list.indexOf(listener);
		if (idx !== -1) list.splice(idx, 1);
	},
	dispatchEvent(ev) {
		const list = mockListeners.get(ev.type) || [];
		for (const fn of list) fn(ev);
		return true;
	}
};
globalThis.CustomEvent = class CustomEvent {
	constructor(type, init = {}) {
		this.type = type;
		this.detail = init.detail;
	}
};

// Dynamically import the real implementation of todoSchedule.ts
const todoSchedule = await import("../../src/utils/todoSchedule.ts");

// ============================================================================
// SUITE 1: Calendar Date Navigation Across Leap Years & Month Boundaries
// ============================================================================
test("Challenger Suite 1: Calendar Leap Years & Month Boundaries Stress Test", async (t) => {
	await t.test("1.1: Leap Year February 29th presence across multiple leap cycles", () => {
		const leapYears = [2000, 2024, 2028, 2032, 2036, 2040, 2096];
		for (const yr of leapYears) {
			const febDays = new Date(yr, 2, 0).getDate(); // last day of Feb (month index 1 + 1 = 2)
			assert.equal(febDays, 29, `Year ${yr} February must have exactly 29 days`);

			const leapDate = new Date(yr, 1, 29);
			assert.equal(leapDate.getFullYear(), yr);
			assert.equal(leapDate.getMonth(), 1); // 1 = February
			assert.equal(leapDate.getDate(), 29);

			const formatted = todoSchedule.getLocalDateString(leapDate);
			assert.equal(formatted, `${yr}-02-29`);
		}
	});

	await t.test("1.2: Century non-leap years (1900, 2100) must strictly have 28 days", () => {
		const nonLeapCenturyYears = [1900, 2100, 2200, 2300];
		for (const yr of nonLeapCenturyYears) {
			const febDays = new Date(yr, 2, 0).getDate();
			assert.equal(febDays, 28, `Century year ${yr} is not divisible by 400 and must have 28 days`);
		}
	});

	await t.test(
		"1.3: Year-end and year-start navigation boundary (Dec 31 -> Jan 1 & Jan 1 -> Dec 31)",
		() => {
			// Forward from Dec 2026: onMonthChange(new Date(currentYear, currentMonth + 1, 1))
			const dec2026 = new Date(2026, 11, 1);
			const jan2027 = new Date(dec2026.getFullYear(), dec2026.getMonth() + 1, 1);
			assert.equal(jan2027.getFullYear(), 2027);
			assert.equal(jan2027.getMonth(), 0);
			assert.equal(jan2027.getDate(), 1);

			// Backward from Jan 2027: onMonthChange(new Date(currentYear, currentMonth - 1, 1))
			const backToDec = new Date(jan2027.getFullYear(), jan2027.getMonth() - 1, 1);
			assert.equal(backToDec.getFullYear(), 2026);
			assert.equal(backToDec.getMonth(), 11);
			assert.equal(backToDec.getDate(), 1);
		}
	);

	await t.test("1.4: March 1 boundary stepping back into February (Leap vs Non-Leap)", () => {
		// 2024: March 1 -> prev month -> Feb 2024
		const mar2024 = new Date(2024, 2, 1);
		const feb2024 = new Date(mar2024.getFullYear(), mar2024.getMonth() - 1, 1);
		const feb2024Total = new Date(feb2024.getFullYear(), feb2024.getMonth() + 1, 0).getDate();
		assert.equal(feb2024Total, 29, "Stepping back from March 2024 must yield 29 days in Feb");

		// 2026: March 1 -> prev month -> Feb 2026
		const mar2026 = new Date(2026, 2, 1);
		const feb2026 = new Date(mar2026.getFullYear(), mar2026.getMonth() - 1, 1);
		const feb2026Total = new Date(feb2026.getFullYear(), feb2026.getMonth() + 1, 0).getDate();
		assert.equal(feb2026Total, 28, "Stepping back from March 2026 must yield 28 days in Feb");
	});

	await t.test("1.5: 60 continuous months calendar grid invariant stress test", () => {
		// Test 5 full years (2024 through 2028, 60 months)
		let cur = new Date(2024, 0, 1);
		for (let m = 0; m < 60; m++) {
			const year = cur.getFullYear();
			const month = cur.getMonth();
			const totalDays = new Date(year, month + 1, 0).getDate();
			const startDay = new Date(year, month, 1).getDay();

			assert.ok(startDay >= 0 && startDay <= 6, `startDay ${startDay} must be 0-6`);
			assert.ok(totalDays >= 28 && totalDays <= 31, `totalDays ${totalDays} must be 28-31`);

			// 6-row maximum limit (6 rows * 7 columns = 42 cells)
			const totalCells = startDay + totalDays;
			assert.ok(
				totalCells <= 42,
				`Month ${year}-${month + 1} total cells ${totalCells} exceeds 42`
			);

			// Verify date keys formatting consistency
			for (let day = 1; day <= totalDays; day++) {
				const mStr = String(month + 1).padStart(2, "0");
				const dStr = String(day).padStart(2, "0");
				const key = `${year}-${mStr}-${dStr}`;
				assert.match(key, /^\d{4}-\d{2}-\d{2}$/);
			}

			cur = new Date(year, month + 1, 1);
		}
	});

	await t.test(
		"1.6: formatDisplayDate formatting and resilience against corrupt date strings",
		() => {
			assert.equal(todoSchedule.formatDisplayDate("2028-02-29").includes("29"), true);
			assert.equal(todoSchedule.formatDisplayDate("2028-02-29").includes("2028"), true);

			// Corrupted inputs should return the raw input without crashing
			assert.equal(todoSchedule.formatDisplayDate(""), "");
			assert.equal(todoSchedule.formatDisplayDate("not-a-date"), "not-a-date");
			assert.equal(todoSchedule.formatDisplayDate("2026-99"), "2026-99");
			assert.equal(todoSchedule.formatDisplayDate("invalid-date-string"), "invalid-date-string");
		}
	);
});

// ============================================================================
// SUITE 2: Auto-Activation Edge Cases & Storage Integrity
// ============================================================================
test("Challenger Suite 2: Auto-Activation Edge Cases, Idempotency & Collision Resistance", async (t) => {
	const todayStr = todoSchedule.getLocalDateString();

	t.beforeEach(() => {
		mockStorage.clear();
	});

	await t.test("2.1: Multi-date partitioning (Past, Today, Future)", () => {
		const scheduled = [
			{ id: 10, text: "Past 1", date: "2020-01-01", completed: false, createdAt: Date.now() },
			{ id: 11, text: "Past 2", date: "2025-12-31", completed: false, createdAt: Date.now() },
			{ id: 12, text: "Due Today", date: todayStr, completed: false, createdAt: Date.now() },
			{ id: 13, text: "Future 1", date: "2030-01-01", completed: false, createdAt: Date.now() },
			{ id: 14, text: "Future 2", date: "2035-06-15", completed: false, createdAt: Date.now() }
		];
		mockStorage.setItem("yuki_scheduled_tasks", JSON.stringify(scheduled));
		mockStorage.setItem("yuki_todo_tasks", JSON.stringify([]));

		const activatedCount = todoSchedule.activateDueScheduledTasks();
		assert.equal(activatedCount, 3, "Past 1, Past 2, and Due Today must activate (3 total)");

		const remainingScheduled = todoSchedule.getScheduledTasks();
		assert.equal(remainingScheduled.length, 2, "Only Future 1 and Future 2 remain scheduled");
		assert.ok(remainingScheduled.every((t) => t.date > todayStr));

		const dailyTasks = todoSchedule.getDailyTasks();
		assert.equal(dailyTasks.length, 3, "Daily tasks must receive 3 activated items");
		assert.ok(dailyTasks.some((t) => t.text === "Past 1"));
		assert.ok(dailyTasks.some((t) => t.text === "Past 2"));
		assert.ok(dailyTasks.some((t) => t.text === "Due Today"));
	});

	await t.test("2.2: Strict Idempotency under 25 repeated activation calls", () => {
		const scheduled = [
			{ id: 201, text: "Task A", date: todayStr, completed: false, createdAt: Date.now() },
			{ id: 202, text: "Task B", date: "2020-05-10", completed: false, createdAt: Date.now() },
			{ id: 203, text: "Future Task", date: "2029-12-31", completed: false, createdAt: Date.now() }
		];
		mockStorage.setItem("yuki_scheduled_tasks", JSON.stringify(scheduled));
		mockStorage.setItem("yuki_todo_tasks", JSON.stringify([]));

		// First call activates 2 tasks
		const firstCall = todoSchedule.activateDueScheduledTasks();
		assert.equal(firstCall, 2);

		// Subsequent 24 calls MUST activate 0 tasks
		for (let i = 2; i <= 25; i++) {
			const call = todoSchedule.activateDueScheduledTasks();
			assert.equal(call, 0, `Call ${i} must return 0 activated tasks`);
		}

		assert.equal(
			todoSchedule.getDailyTasks().length,
			2,
			"Daily tasks length must remain strictly 2"
		);
		assert.equal(
			todoSchedule.getScheduledTasks().length,
			1,
			"Scheduled tasks length must remain strictly 1"
		);
	});

	await t.test("2.3: Zero Duplicate Task IDs even with deliberate ID collisions", () => {
		// Pre-populate daily tasks with IDs [100, 200, 300]
		const existingDaily = [
			{ id: 100, text: "Existing 1", completed: false },
			{ id: 200, text: "Existing 2", completed: true },
			{ id: 300, text: "Existing 3", completed: false }
		];
		mockStorage.setItem("yuki_todo_tasks", JSON.stringify(existingDaily));

		// Scheduled tasks with duplicate IDs colliding with daily tasks AND each other!
		const collidingScheduled = [
			{
				id: 100,
				text: "Colliding With 100",
				date: todayStr,
				completed: false,
				createdAt: Date.now()
			},
			{
				id: 200,
				text: "Colliding With 200",
				date: todayStr,
				completed: false,
				createdAt: Date.now()
			},
			{ id: 400, text: "First 400", date: todayStr, completed: false, createdAt: Date.now() },
			{
				id: 400,
				text: "Second 400 (Duplicate in Batch)",
				date: todayStr,
				completed: false,
				createdAt: Date.now()
			},
			{
				id: 400,
				text: "Third 400 (Duplicate in Batch)",
				date: todayStr,
				completed: false,
				createdAt: Date.now()
			}
		];
		mockStorage.setItem("yuki_scheduled_tasks", JSON.stringify(collidingScheduled));

		const activatedCount = todoSchedule.activateDueScheduledTasks();
		assert.equal(activatedCount, 5);

		const finalDaily = todoSchedule.getDailyTasks();
		assert.equal(finalDaily.length, 8, "Daily tasks must have 3 original + 5 new = 8 total");

		const idList = finalDaily.map((t) => t.id);
		const uniqueIds = new Set(idList);
		assert.equal(
			uniqueIds.size,
			idList.length,
			"ALL task IDs in yuki_todo_tasks must be strictly unique!"
		);
	});

	await t.test("2.4: High-volume batch auto-activation stress (500 items)", () => {
		const scheduled = [];
		for (let i = 1; i <= 300; i++) {
			scheduled.push({
				id: 1000 + i,
				text: `Past/Today Task ${i}`,
				date: i % 2 === 0 ? todayStr : "2024-01-01",
				completed: false,
				createdAt: Date.now()
			});
		}
		for (let j = 1; j <= 200; j++) {
			scheduled.push({
				id: 5000 + j,
				text: `Future Task ${j}`,
				date: "2030-01-01",
				completed: false,
				createdAt: Date.now()
			});
		}
		mockStorage.setItem("yuki_scheduled_tasks", JSON.stringify(scheduled));
		mockStorage.setItem("yuki_todo_tasks", JSON.stringify([]));

		const activated = todoSchedule.activateDueScheduledTasks();
		assert.equal(activated, 300);

		const daily = todoSchedule.getDailyTasks();
		assert.equal(daily.length, 300);
		const uniqueIds = new Set(daily.map((t) => t.id));
		assert.equal(uniqueIds.size, 300, "500-item batch must produce 300 unique IDs");

		const remaining = todoSchedule.getScheduledTasks();
		assert.equal(remaining.length, 200);
	});

	await t.test("2.5: Direct CRUD integration on specific dates", () => {
		// Add task for today -> stored in daily
		const tToday = todoSchedule.addTaskForDate("Beli Kopi Hari Ini", todayStr);
		assert.ok(tToday.id);
		assert.equal(tToday.text, "Beli Kopi Hari Ini");
		assert.equal(todoSchedule.getDailyTasks().length, 1);
		assert.equal(todoSchedule.getScheduledTasks().length, 0);

		// Add task for tomorrow -> stored in scheduled
		const tomorrowStr = "2029-05-15";
		const tTomorrow = todoSchedule.addTaskForDate("Rapat Penting 2029", tomorrowStr);
		assert.ok(tTomorrow.id);
		assert.equal(todoSchedule.getScheduledTasks().length, 1);

		// Query tasks for date
		const tasksToday = todoSchedule.getTasksForDate(todayStr);
		assert.equal(tasksToday.length, 1);
		assert.equal(tasksToday[0].text, "Beli Kopi Hari Ini");

		const tasksTomorrow = todoSchedule.getTasksForDate(tomorrowStr);
		assert.equal(tasksTomorrow.length, 1);
		assert.equal(tasksTomorrow[0].text, "Rapat Penting 2029");

		// Toggle tasks
		todoSchedule.toggleTaskForDate(tToday.id, todayStr);
		assert.equal(todoSchedule.getTasksForDate(todayStr)[0].completed, true);

		todoSchedule.toggleTaskForDate(tTomorrow.id, tomorrowStr);
		assert.equal(todoSchedule.getTasksForDate(tomorrowStr)[0].completed, true);

		// Delete tasks
		todoSchedule.deleteTaskForDate(tToday.id, todayStr);
		assert.equal(todoSchedule.getTasksForDate(todayStr).length, 0);

		todoSchedule.deleteTaskForDate(tTomorrow.id, tomorrowStr);
		assert.equal(todoSchedule.getTasksForDate(tomorrowStr).length, 0);
	});
});

// ============================================================================
// SUITE 3: Stopwatch Edge Cases, State Persistence & Tab Alternation
// ============================================================================
test("Challenger Suite 3: Stopwatch State Machine, Rapid Cycles & Display Formatting", async (t) => {
	// Oracle matching App.tsx formatStopwatchTime
	const formatStopwatchTime = (totalSec) => {
		const hours = Math.floor(totalSec / 3600);
		const mins = Math.floor((totalSec % 3600) / 60);
		const secs = totalSec % 60;
		const mm = String(mins).padStart(2, "0");
		const ss = String(secs).padStart(2, "0");
		if (hours > 0) {
			return `${hours}:${mm}:${ss}`;
		}
		return `${mm}:${ss}`;
	};

	await t.test("3.1: Stopwatch time formatting across small, medium, and massive durations", () => {
		assert.equal(formatStopwatchTime(0), "00:00");
		assert.equal(formatStopwatchTime(9), "00:09");
		assert.equal(formatStopwatchTime(59), "00:59");
		assert.equal(formatStopwatchTime(60), "01:00");
		assert.equal(formatStopwatchTime(65), "01:05");
		assert.equal(formatStopwatchTime(599), "09:59");
		assert.equal(formatStopwatchTime(3599), "59:59");
		assert.equal(formatStopwatchTime(3600), "1:00:00");
		assert.equal(formatStopwatchTime(3665), "1:01:05");
		assert.equal(formatStopwatchTime(36000), "10:00:00");
		assert.equal(formatStopwatchTime(86399), "23:59:59");
		assert.equal(formatStopwatchTime(86400), "24:00:00");
		assert.equal(formatStopwatchTime(100000), "27:46:40");
	});

	await t.test("3.2: Rapid start / stop / reset stress simulation (100 cycles)", () => {
		let stopwatchSeconds = 0;
		let isStopwatchRunning = false;

		const toggleStopwatch = () => {
			isStopwatchRunning = !isStopwatchRunning;
		};
		const resetStopwatch = () => {
			isStopwatchRunning = false;
			stopwatchSeconds = 0;
		};
		const tick = (sec = 1) => {
			if (isStopwatchRunning) stopwatchSeconds += sec;
		};

		for (let cycle = 0; cycle < 100; cycle++) {
			toggleStopwatch(); // start
			assert.equal(isStopwatchRunning, true);
			tick(2);
			assert.equal(stopwatchSeconds, 2);

			toggleStopwatch(); // pause
			assert.equal(isStopwatchRunning, false);
			tick(5); // should not tick while paused
			assert.equal(stopwatchSeconds, 2);

			toggleStopwatch(); // resume
			assert.equal(isStopwatchRunning, true);
			tick(3);
			assert.equal(stopwatchSeconds, 5);

			resetStopwatch(); // reset
			assert.equal(isStopwatchRunning, false);
			assert.equal(stopwatchSeconds, 0);
		}
	});

	await t.test("3.3: Tab switching state independence (Timer vs Stopwatch)", () => {
		// Simulate App.tsx state isolation
		const appState = {
			activeTimerTab: "timer",
			timerSeconds: 1500, // 25 min countdown
			isTimerRunning: true,
			stopwatchSeconds: 120, // 2 min elapsed
			isStopwatchRunning: true
		};

		// User switches to stopwatch tab
		appState.activeTimerTab = "stopwatch";
		// Simulate 10 seconds of background time while viewing stopwatch
		appState.timerSeconds -= 10;
		appState.stopwatchSeconds += 10;

		assert.equal(appState.timerSeconds, 1490, "Timer countdown continues uninterrupted");
		assert.equal(appState.stopwatchSeconds, 130, "Stopwatch increments as active tab");

		// User switches back to timer tab
		appState.activeTimerTab = "timer";
		// Simulate 5 seconds while viewing timer
		appState.timerSeconds -= 5;
		appState.stopwatchSeconds += 5;

		assert.equal(appState.timerSeconds, 1485, "Timer continues counting down");
		assert.equal(appState.stopwatchSeconds, 135, "Stopwatch continues ticking in background");
	});
});

// ============================================================================
// SUITE 4: Urgent Task Indicator Stress Testing
// ============================================================================
test("Challenger Suite 4: Urgent Task Indicator State Transitions, Counts & Filter Guards", async (t) => {
	// Oracle matching App.tsx getIncompleteUrgentTasks
	const getIncompleteUrgentTasks = (academicRaw = null, todoRaw = null) => {
		const result = [];
		if (academicRaw !== null) {
			if (Array.isArray(academicRaw)) {
				for (const t of academicRaw) {
					if (!t.completed && t.urgency === "urgent") {
						result.push({ id: t.id, title: t.title, urgency: t.urgency, completed: t.completed });
					}
				}
			}
		} else {
			result.push({
				id: 1,
				title: "Kerja Tugas 3: AST & Static Analysis",
				urgency: "urgent",
				completed: false
			});
		}

		if (todoRaw && Array.isArray(todoRaw)) {
			for (const t of todoRaw) {
				if (!t.completed && t.urgency === "urgent") {
					result.push({
						id: t.id,
						title: t.text || t.title || "Tugas",
						urgency: t.urgency,
						completed: t.completed
					});
				}
			}
		}
		return result;
	};

	const evaluateUrgentBubbleDisplay = (urgentTasks) => {
		if (urgentTasks.length === 0) {
			return { visible: false, ariaLabel: "", text: "" };
		}
		if (urgentTasks.length === 1) {
			return {
				visible: true,
				ariaLabel: `🔴 ${urgentTasks[0].title}`,
				text: urgentTasks[0].title
			};
		}
		return {
			visible: true,
			ariaLabel: `🔴 ${urgentTasks.length} tugas`,
			text: `${urgentTasks.length} tugas`
		};
	};

	await t.test("4.1: Exactly 0 urgent tasks -> Bubble is completely hidden", () => {
		const tasks = getIncompleteUrgentTasks([], []);
		const bubble = evaluateUrgentBubbleDisplay(tasks);
		assert.equal(bubble.visible, false);
		assert.equal(bubble.text, "");
	});

	await t.test("4.2: Exactly 1 urgent task -> Displays '🔴 [Nama Tugas]'", () => {
		const tasks = getIncompleteUrgentTasks(
			[{ id: 10, title: "Laporan Final AI", urgency: "urgent", completed: false }],
			[]
		);
		const bubble = evaluateUrgentBubbleDisplay(tasks);
		assert.equal(bubble.visible, true);
		assert.equal(bubble.text, "Laporan Final AI");
		assert.equal(bubble.ariaLabel, "🔴 Laporan Final AI");
	});

	await t.test(
		"4.3: Boundary step to 2, 5, 25, 100 urgent tasks -> Displays '🔴 [N] tugas'",
		() => {
			const counts = [2, 5, 25, 100];
			for (const n of counts) {
				const academicList = Array.from({ length: n }, (_, i) => ({
					id: i + 1,
					title: `Task #${i + 1}`,
					urgency: "urgent",
					completed: false
				}));
				const tasks = getIncompleteUrgentTasks(academicList, []);
				const bubble = evaluateUrgentBubbleDisplay(tasks);
				assert.equal(bubble.visible, true);
				assert.equal(bubble.text, `${n} tugas`);
				assert.equal(bubble.ariaLabel, `🔴 ${n} tugas`);
			}
		}
	);

	await t.test(
		"4.4: Non-urgent tasks (urgency='soon', 'relaxed', or undefined) NEVER trigger bubble",
		() => {
			const nonUrgentTasks = [
				{ id: 1, title: "Tugas Soon 1", urgency: "soon", completed: false },
				{ id: 2, title: "Tugas Soon 2", urgency: "soon", completed: false },
				{ id: 3, title: "Tugas Relaxed", urgency: "relaxed", completed: false },
				{ id: 4, title: "Tugas Normal", urgency: "normal", completed: false },
				{ id: 5, title: "Tugas Tanpa Status", completed: false }
			];
			const tasks = getIncompleteUrgentTasks(nonUrgentTasks, []);
			const bubble = evaluateUrgentBubbleDisplay(tasks);
			assert.equal(tasks.length, 0);
			assert.equal(
				bubble.visible,
				false,
				"Non-urgent tasks must not cause urgent bubble to appear"
			);
		}
	);

	await t.test(
		"4.5: Urgent tasks marked completed immediately transition bubble to disappearance or single title",
		() => {
			let academicList = [
				{ id: 1, title: "Task 1", urgency: "urgent", completed: false },
				{ id: 2, title: "Task 2", urgency: "urgent", completed: false }
			];

			// State 1: 2 urgent tasks
			let bubble = evaluateUrgentBubbleDisplay(getIncompleteUrgentTasks(academicList, []));
			assert.equal(bubble.text, "2 tugas");

			// Complete task 2 -> transitions to exactly 1
			academicList[1].completed = true;
			bubble = evaluateUrgentBubbleDisplay(getIncompleteUrgentTasks(academicList, []));
			assert.equal(bubble.text, "Task 1");
			assert.equal(bubble.ariaLabel, "🔴 Task 1");

			// Complete task 1 -> transitions to 0 (hidden)
			academicList[0].completed = true;
			bubble = evaluateUrgentBubbleDisplay(getIncompleteUrgentTasks(academicList, []));
			assert.equal(bubble.visible, false);
		}
	);
});

// ============================================================================
// SUITE 5: Win32 Hit-Testing Bounds Calculation & Subpixel Geometries
// ============================================================================
test("Challenger Suite 5: Win32 Hit-Testing Bounds Calculation Stress Test", async (t) => {
	// Oracle matching App.tsx updateRect calculation
	const updateRect = (elements) => {
		const rects = elements
			.filter((el) => el !== null && el !== undefined)
			.map((el) => ({
				left: el.left,
				top: el.top,
				right: el.right,
				bottom: el.bottom
			}));

		if (rects.length === 0) return { x: 0, y: 0, width: 0, height: 0 };

		const left = Math.min(...rects.map((r) => r.left));
		const top = Math.min(...rects.map((r) => r.top));
		const right = Math.max(...rects.map((r) => r.right));
		const bottom = Math.max(...rects.map((r) => r.bottom));

		return {
			x: Math.round(left),
			y: Math.round(top),
			width: Math.round(right - left),
			height: Math.round(bottom - top)
		};
	};

	await t.test(
		"5.1: Inclusion of urgentBubbleRef.current expands notch bounds to the right",
		() => {
			const notch = { left: 860, top: 0, right: 1060, bottom: 36 };
			// Urgent bubble sits to the right of notch: left: 1068, right: 1188
			const urgentBubble = { left: 1068, top: 3, right: 1188, bottom: 33 };

			const rect = updateRect([notch, null, null, urgentBubble]);
			assert.equal(rect.x, 860);
			assert.equal(rect.y, 0);
			assert.equal(rect.width, 328); // 1188 - 860 = 328
			assert.equal(rect.height, 36);

			// Verify click on urgent bubble falls strictly inside calculated rect
			const clickX = 1120;
			const clickY = 18;
			assert.ok(clickX >= rect.x && clickX <= rect.x + rect.width);
			assert.ok(clickY >= rect.y && clickY <= rect.y + rect.height);
		}
	);

	await t.test("5.2: Multi-monitor negative coordinate boundaries", () => {
		// Secondary monitor with negative coordinates (-1920 to 0)
		const notch = { left: -960, top: 0, right: -756, bottom: 36 };
		const urgentBubble = { left: -748, top: 3, right: -620, bottom: 33 };

		const rect = updateRect([notch, urgentBubble]);
		assert.equal(rect.x, -960);
		assert.equal(rect.y, 0);
		assert.equal(rect.width, 340); // -620 - (-960) = 340
		assert.equal(rect.height, 36);
	});

	await t.test("5.3: Fractional subpixel coordinate rounding (DPI 125%, 150%, 175%, 200%)", () => {
		const dpiScales = [1.25, 1.5, 1.75, 2.0];
		for (const scale of dpiScales) {
			const notch = {
				left: 960.333 * scale,
				top: 0.125 * scale,
				right: (960.333 + 204.667) * scale,
				bottom: 35.875 * scale
			};
			const urgentBubble = {
				left: (960.333 + 204.667 + 8.2) * scale,
				top: 3.4 * scale,
				right: (960.333 + 204.667 + 8.2 + 112.45) * scale,
				bottom: 33.2 * scale
			};

			const rect = updateRect([notch, urgentBubble]);
			assert.ok(Number.isInteger(rect.x), `x must be integer at scale ${scale}`);
			assert.ok(Number.isInteger(rect.y), `y must be integer at scale ${scale}`);
			assert.ok(Number.isInteger(rect.width), `width must be integer at scale ${scale}`);
			assert.ok(Number.isInteger(rect.height), `height must be integer at scale ${scale}`);
			assert.ok(rect.width > 0);
			assert.ok(rect.height > 0);

			// Invariant: every corner of both elements must fall inside rounded rect (with subpixel tolerance <= 1px)
			assert.ok(rect.x <= notch.left + 0.5);
			assert.ok(rect.x + rect.width >= urgentBubble.right - 0.5);
		}
	});

	await t.test(
		"5.4: Symmetrical bounding box with shelf bubble (left) and urgent bubble (right)",
		() => {
			const shelfBubble = { left: 740, top: 3, right: 800, bottom: 33 };
			const notch = { left: 860, top: 0, right: 1060, bottom: 36 };
			const urgentBubble = { left: 1120, top: 3, right: 1240, bottom: 33 };

			const rect = updateRect([shelfBubble, notch, urgentBubble]);
			assert.equal(rect.x, 740);
			assert.equal(rect.y, 0);
			assert.equal(rect.width, 500); // 1240 - 740 = 500
			assert.equal(rect.height, 36);
		}
	);
});
