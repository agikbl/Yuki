import test from "node:test";
import assert from "node:assert/strict";

// Setup global mock environment for localStorage and window events
const memoryStore = new Map();
globalThis.localStorage = {
	getItem: (key) => memoryStore.get(key) ?? null,
	setItem: (key, val) => memoryStore.set(key, String(val)),
	removeItem: (key) => memoryStore.delete(key),
	clear: () => memoryStore.clear()
};

const dispatchedEvents = [];
globalThis.window = {
	dispatchEvent: (event) => {
		dispatchedEvents.push(event);
		return true;
	}
};
globalThis.CustomEvent = class CustomEvent {
	constructor(type, init = {}) {
		this.type = type;
		this.detail = init.detail;
	}
};

const todoSchedule = await import("../src/utils/todoSchedule.ts");

test("Unit Tests — todoSchedule.ts Implementation", async (t) => {
	t.beforeEach(() => {
		memoryStore.clear();
		dispatchedEvents.length = 0;
	});

	await t.test("1. getLocalDateString formats local date as YYYY-MM-DD", () => {
		const fixedDate = new Date(2026, 10, 3); // Nov 3, 2026
		const formatted = todoSchedule.getLocalDateString(fixedDate);
		assert.equal(formatted, "2026-11-03");

		const newYear = new Date(2027, 0, 1); // Jan 1, 2027
		assert.equal(todoSchedule.getLocalDateString(newYear), "2027-01-01");
	});

	await t.test("2. formatDisplayDate formats Indonesian date string", () => {
		const display = todoSchedule.formatDisplayDate("2026-11-03");
		assert.ok(display.includes("2026"));
		assert.ok(display.includes("3") || display.includes("03"));
	});

	await t.test("3. Daily tasks storage read, write, and event dispatch", () => {
		assert.deepEqual(todoSchedule.getDailyTasks(), []);

		const tasks = [
			{ id: 1, text: "Daily task 1", completed: false },
			{ id: 2, text: "Daily task 2", completed: true }
		];
		todoSchedule.saveDailyTasks(tasks);

		assert.equal(todoSchedule.getDailyTasks().length, 2);
		assert.equal(dispatchedEvents.length, 1);
		assert.equal(dispatchedEvents[0].type, "yuki-todo-updated");
		assert.equal(dispatchedEvents[0].detail.count, 2);
	});

	await t.test("4. Scheduled tasks storage read, write, and event dispatch", () => {
		assert.deepEqual(todoSchedule.getScheduledTasks(), []);

		const scheduled = [
			{ id: 10, text: "Future task", date: "2026-11-20", completed: false, createdAt: Date.now() }
		];
		todoSchedule.saveScheduledTasks(scheduled);

		assert.equal(todoSchedule.getScheduledTasks().length, 1);
		assert.equal(dispatchedEvents.length, 1);
		assert.equal(dispatchedEvents[0].type, "yuki-scheduled-updated");
		assert.equal(dispatchedEvents[0].detail.count, 1);
	});

	await t.test(
		"5. addTaskForDate: routes to daily store if today, scheduled store if future",
		() => {
			const todayStr = todoSchedule.getLocalDateString();
			const futureStr = "2026-12-25";

			// Add for today
			const taskToday = todoSchedule.addTaskForDate("Task for today", todayStr);
			assert.equal(taskToday.text, "Task for today");
			assert.equal(taskToday.completed, false);
			assert.equal(todoSchedule.getDailyTasks().length, 1);
			assert.equal(todoSchedule.getScheduledTasks().length, 0);

			// Add for future
			const taskFuture = todoSchedule.addTaskForDate("Task for Christmas", futureStr);
			assert.equal(taskFuture.text, "Task for Christmas");
			assert.equal(todoSchedule.getDailyTasks().length, 1);
			assert.equal(todoSchedule.getScheduledTasks().length, 1);
			assert.equal(todoSchedule.getScheduledTasks()[0].date, futureStr);
		}
	);

	await t.test("6. getTasksForDate: retrieves matching tasks per date", () => {
		const todayStr = todoSchedule.getLocalDateString();
		todoSchedule.addTaskForDate("Today A", todayStr);
		todoSchedule.addTaskForDate("Tomorrow B", "2026-11-04");
		todoSchedule.addTaskForDate("Next week C", "2026-11-10");

		const todayTasks = todoSchedule.getTasksForDate(todayStr);
		assert.equal(todayTasks.length, 1);
		assert.equal(todayTasks[0].text, "Today A");

		const tomorrowTasks = todoSchedule.getTasksForDate("2026-11-04");
		assert.equal(tomorrowTasks.length, 1);
		assert.equal(tomorrowTasks[0].text, "Tomorrow B");

		const emptyTasks = todoSchedule.getTasksForDate("2026-11-05");
		assert.equal(emptyTasks.length, 0);
	});

	await t.test("7. toggleTaskForDate and deleteTaskForDate on both stores", () => {
		const todayStr = todoSchedule.getLocalDateString();
		const tToday = todoSchedule.addTaskForDate("Toggle daily", todayStr);
		const tFuture = todoSchedule.addTaskForDate("Toggle future", "2026-11-08");

		// Toggle daily
		todoSchedule.toggleTaskForDate(tToday.id, todayStr);
		assert.equal(todoSchedule.getTasksForDate(todayStr)[0].completed, true);

		// Toggle future
		todoSchedule.toggleTaskForDate(tFuture.id, "2026-11-08");
		assert.equal(todoSchedule.getTasksForDate("2026-11-08")[0].completed, true);

		// Delete daily
		todoSchedule.deleteTaskForDate(tToday.id, todayStr);
		assert.equal(todoSchedule.getTasksForDate(todayStr).length, 0);

		// Delete future
		todoSchedule.deleteTaskForDate(tFuture.id, "2026-11-08");
		assert.equal(todoSchedule.getTasksForDate("2026-11-08").length, 0);
	});

	await t.test("8. getDatesWithTasks returns set of active dates", () => {
		const todayStr = todoSchedule.getLocalDateString();
		todoSchedule.addTaskForDate("Task 1", todayStr);
		todoSchedule.addTaskForDate("Task 2", "2026-11-15");
		todoSchedule.addTaskForDate("Task 3", "2026-11-20");

		const dates = todoSchedule.getDatesWithTasks();
		assert.ok(dates.has(todayStr));
		assert.ok(dates.has("2026-11-15"));
		assert.ok(dates.has("2026-11-20"));
		assert.equal(dates.has("2026-11-16"), false);
	});

	await t.test(
		"9. activateDueScheduledTasks migrates due tasks and dispatches yuki-todo-updated",
		() => {
			const todayStr = todoSchedule.getLocalDateString();

			const scheduled = [
				{ id: 101, text: "Past task 1", date: "2026-01-01", completed: false, createdAt: 1 },
				{ id: 102, text: "Due today task", date: todayStr, completed: false, createdAt: 2 },
				{ id: 103, text: "Future task", date: "2099-12-31", completed: false, createdAt: 3 }
			];
			todoSchedule.saveScheduledTasks(scheduled);

			dispatchedEvents.length = 0;
			const activatedCount = todoSchedule.activateDueScheduledTasks();

			assert.equal(activatedCount, 2, "2 tasks due today or earlier migrated");

			// Check remaining scheduled
			const remainingScheduled = todoSchedule.getScheduledTasks();
			assert.equal(remainingScheduled.length, 1);
			assert.equal(remainingScheduled[0].text, "Future task");

			// Check daily store
			const daily = todoSchedule.getDailyTasks();
			assert.equal(daily.length, 2);
			assert.equal(daily[0].text, "Past task 1");
			assert.equal(daily[1].text, "Due today task");

			// Check event dispatch
			const updateEvent = dispatchedEvents.find((e) => e.type === "yuki-todo-updated");
			assert.ok(updateEvent);
			assert.equal(updateEvent.detail.count, 2);

			// Running again should activate 0
			const secondRun = todoSchedule.activateDueScheduledTasks();
			assert.equal(secondRun, 0);
			assert.equal(todoSchedule.getDailyTasks().length, 2);
		}
	);
});
