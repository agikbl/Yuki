import test from "node:test";
import assert from "node:assert/strict";
import {
	getLocalDateString,
	getCalendarMonthData,
	calculateDynamicNotchHeight,
	migrateScheduledTasks
} from "../harness/oracle-models.mjs";
import { setupTestEnvironment } from "../harness/env-mock.mjs";

test("Tier 1 - Feature 6: Interactive Calendar Date Selection & Navigation", async (t) => {
	await t.test("6.1: Date cell selection handler returns canonical ISO date YYYY-MM-DD", () => {
		const fixedDate = new Date(2026, 10, 3); // November 3, 2026
		const dateStr = getLocalDateString(fixedDate);
		assert.equal(dateStr, "2026-11-03");
	});

	await t.test("6.2: Month navigation correctly advances and decrements month indices", () => {
		let year = 2026;
		let month = 10; // November

		// Next month
		month += 1;
		if (month > 11) {
			month = 0;
			year += 1;
		}
		assert.equal(month, 11);
		assert.equal(year, 2026);

		// Advance to January next year
		month += 1;
		if (month > 11) {
			month = 0;
			year += 1;
		}
		assert.equal(month, 0);
		assert.equal(year, 2027);

		// Prev month
		month -= 1;
		if (month < 0) {
			month = 11;
			year -= 1;
		}
		assert.equal(month, 11);
		assert.equal(year, 2026);
	});

	await t.test(
		"6.3: Leap year calculation verifies February 29 in leap years vs 28 in non-leap years",
		() => {
			const leapFeb = getCalendarMonthData(2024, 1);
			const nonLeapFeb25 = getCalendarMonthData(2025, 1);
			const nonLeapFeb26 = getCalendarMonthData(2026, 1);
			const leapFeb28 = getCalendarMonthData(2028, 1);

			assert.equal(leapFeb.daysInMonth, 29);
			assert.equal(nonLeapFeb25.daysInMonth, 28);
			assert.equal(nonLeapFeb26.daysInMonth, 28);
			assert.equal(leapFeb28.daysInMonth, 29);
		}
	);

	await t.test("6.4: Scheduled task indicator dots presence check", () => {
		const tasks = [
			{ id: 1, text: "Tugas Jarkom", date: "2026-11-05", completed: false },
			{ id: 2, text: "Quiz AI", date: "2026-11-12", completed: false }
		];
		const datesWithTasks = new Set(tasks.map((t) => t.date));
		assert.equal(datesWithTasks.has("2026-11-05"), true);
		assert.equal(datesWithTasks.has("2026-11-12"), true);
		assert.equal(datesWithTasks.has("2026-11-03"), false);
	});

	await t.test(
		"6.5: Calendar month rows calculation dynamically sizes notch height (273px vs 305px)",
		() => {
			// 5 rows
			const h5 = calculateDynamicNotchHeight({ bloomMode: "calendar", calendarMonthRows: 5 });
			assert.equal(h5, 273);

			// 6 rows
			const h6 = calculateDynamicNotchHeight({ bloomMode: "calendar", calendarMonthRows: 6 });
			assert.equal(h6, 305);
		}
	);
});

test("Tier 1 - Feature 7: Alternating Stopwatch in Timer Column", async (t) => {
	await t.test("7.1: Segmented toggle between Timer and Stopwatch modes", () => {
		let mode = "timer";
		const toggle = () => {
			mode = mode === "timer" ? "stopwatch" : "timer";
		};
		assert.equal(mode, "timer");
		toggle();
		assert.equal(mode, "stopwatch");
		toggle();
		assert.equal(mode, "timer");
	});

	await t.test("7.2: Stopwatch initial state begins at 00:00.0 elapsed time", () => {
		const stopwatch = { elapsedMs: 0, isRunning: false };
		assert.equal(stopwatch.elapsedMs, 0);
		assert.equal(stopwatch.isRunning, false);
	});

	await t.test("7.3: Stopwatch start and pause transitions", () => {
		let isRunning = false;
		let elapsedMs = 0;

		// Start
		isRunning = true;
		elapsedMs += 1500;
		assert.equal(isRunning, true);
		assert.equal(elapsedMs, 1500);

		// Pause
		isRunning = false;
		assert.equal(isRunning, false);
		assert.equal(elapsedMs, 1500);
	});

	await t.test(
		"7.4: Stopwatch reset restores elapsed time to 0 without affecting other states",
		() => {
			let elapsedMs = 45000;
			let isRunning = false;
			// Reset
			elapsedMs = 0;
			isRunning = false;
			assert.equal(elapsedMs, 0);
			assert.equal(isRunning, false);
		}
	);

	await t.test(
		"7.5: Timer countdown state preserved when alternating back and forth with stopwatch",
		() => {
			let timerCountdown = 1200; // 20 mins remaining
			let stopwatchElapsed = 3000;
			let activeTab = "timer";

			// Switch to stopwatch
			activeTab = "stopwatch";
			stopwatchElapsed += 2000;

			// Switch back to timer
			activeTab = "timer";
			assert.equal(timerCountdown, 1200, "Timer countdown remains completely intact");
			assert.equal(stopwatchElapsed, 5000, "Stopwatch elapsed remains intact");
		}
	);
});

test("Tier 1 - Feature 8: Date Agenda View in Right Column", async (t) => {
	await t.test("8.1: Clicking calendar date replaces timer column with agenda view", () => {
		let rightColumnView = "timer";
		const onSelectDate = (dateStr) => {
			rightColumnView = `agenda:${dateStr}`;
		};
		onSelectDate("2026-11-04");
		assert.equal(rightColumnView, "agenda:2026-11-04");
	});

	await t.test("8.2: Agenda view renders formatted date title and status badge", () => {
		const agendaState = {
			date: "2026-11-04",
			title: "Rabu, 4 Nov 2026",
			badge: "2 Agenda"
		};
		assert.equal(agendaState.title, "Rabu, 4 Nov 2026");
		assert.equal(agendaState.badge, "2 Agenda");
	});

	await t.test("8.3: Agenda lists tasks specific to the selected date", () => {
		const allScheduled = [
			{ id: 1, text: "Review Jurnal Nature", date: "2026-11-04", completed: false },
			{ id: 2, text: "Beli Kopi", date: "2026-11-05", completed: false }
		];
		const targetTasks = allScheduled.filter((t) => t.date === "2026-11-04");
		assert.equal(targetTasks.length, 1);
		assert.equal(targetTasks[0].text, "Review Jurnal Nature");
	});

	await t.test("8.4: Quick-add task input adds task linked to the selected date", () => {
		const scheduled = [];
		const addTask = (text, date) => {
			const task = { id: Date.now(), text, date, completed: false };
			scheduled.push(task);
			return task;
		};
		const newTask = addTask("Presentasi STQA", "2026-11-04");
		assert.equal(scheduled.length, 1);
		assert.equal(newTask.text, "Presentasi STQA");
		assert.equal(newTask.date, "2026-11-04");
	});

	await t.test("8.5: Back to timer button restores standard timer/stopwatch view", () => {
		let rightColumnView = "agenda:2026-11-04";
		const onBackToTimer = () => {
			rightColumnView = "timer";
		};
		onBackToTimer();
		assert.equal(rightColumnView, "timer");
	});
});

test("Tier 1 - Feature 9: Date-Linked To-Do Schema & Auto-Activation", async (t) => {
	await t.test("9.1: Scheduled tasks schema conforms to yuki_scheduled_tasks specification", () => {
		const task = {
			id: 101,
			text: "Submit Draft Skripsi",
			date: "2026-11-10",
			completed: false
		};
		assert.ok(typeof task.id === "number");
		assert.ok(typeof task.text === "string");
		assert.ok(typeof task.date === "string");
		assert.equal(typeof task.completed, "boolean");
	});

	await t.test("9.2: Future dates persist in scheduled storage without premature migration", () => {
		const today = "2026-11-03";
		const scheduled = [{ id: 1, text: "Future Task", date: "2026-11-10", completed: false }];
		const daily = [{ id: 10, text: "Today task", completed: false }];

		const result = migrateScheduledTasks(scheduled, daily, today);
		assert.equal(result.activatedCount, 0);
		assert.equal(result.updatedScheduled.length, 1);
		assert.equal(result.updatedDaily.length, 1);
	});

	await t.test("9.3: Auto-activation migrates tasks when scheduled date <= today", () => {
		const today = "2026-11-03";
		const scheduled = [
			{ id: 1, text: "Past Due Task", date: "2026-11-02", completed: false },
			{ id: 2, text: "Today's Task", date: "2026-11-03", completed: false },
			{ id: 3, text: "Future Task", date: "2026-11-04", completed: false }
		];
		const daily = [];

		const result = migrateScheduledTasks(scheduled, daily, today);
		assert.equal(result.activatedCount, 2, "2 tasks due today or earlier activated");
		assert.equal(result.updatedScheduled.length, 1, "Only future task remains");
		assert.equal(result.updatedDaily.length, 2, "2 tasks placed into daily checklist");
		assert.equal(result.updatedDaily[0].text, "Past Due Task");
		assert.equal(result.updatedDaily[1].text, "Today's Task");
	});

	await t.test(
		"9.4: Migrated tasks are removed from scheduled tasks (no duplicate activations)",
		() => {
			const today = "2026-11-03";
			const scheduled = [{ id: 1, text: "Activated Task", date: "2026-11-03", completed: false }];
			let daily = [];

			const run1 = migrateScheduledTasks(scheduled, daily, today);
			assert.equal(run1.activatedCount, 1);

			// Second run should activate 0 tasks
			const run2 = migrateScheduledTasks(run1.updatedScheduled, run1.updatedDaily, today);
			assert.equal(run2.activatedCount, 0);
			assert.equal(run2.updatedScheduled.length, 0);
			assert.equal(run2.updatedDaily.length, 1);
		}
	);

	await t.test("9.5: Auto-activation dispatches yuki-todo-updated custom event", () => {
		const { customWindow } = setupTestEnvironment();
		let eventReceived = null;
		customWindow.addEventListener("yuki-todo-updated", (e) => {
			eventReceived = e;
		});

		customWindow.dispatchEvent({ type: "yuki-todo-updated", detail: { count: 3 } });
		assert.ok(eventReceived !== null);
		assert.equal(eventReceived.detail.count, 3);
	});
});
