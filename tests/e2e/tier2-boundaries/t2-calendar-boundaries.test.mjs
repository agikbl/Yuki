import test from "node:test";
import assert from "node:assert/strict";
import {
	getLocalDateString,
	getCalendarMonthData,
	migrateScheduledTasks
} from "../harness/oracle-models.mjs";

test("Tier 2 - Calendar & Agenda Boundaries & Corner Cases", async (t) => {
	await t.test("2.1: Year-end rollover boundary: Dec 31, 2026 to Jan 1, 2027", () => {
		const dec31 = new Date(2026, 11, 31);
		assert.equal(getLocalDateString(dec31), "2026-12-31");

		const jan1 = new Date(2027, 0, 1);
		assert.equal(getLocalDateString(jan1), "2027-01-01");
	});

	await t.test("2.2: Leap year month end vs non-leap year month end", () => {
		// 2024 leap year Feb has 29 days
		const feb24 = getCalendarMonthData(2024, 1);
		assert.equal(feb24.daysInMonth, 29);

		// 2026 non-leap year Feb has 28 days
		const feb26 = getCalendarMonthData(2026, 1);
		assert.equal(feb26.daysInMonth, 28);

		// Month navigation into March from Feb 29
		const d = new Date(2024, 1, 29);
		d.setDate(d.getDate() + 1);
		assert.equal(getLocalDateString(d), "2024-03-01");
	});

	await t.test("2.3: Midnight auto-activation boundary comparison (date <= todayStr)", () => {
		const today = "2026-11-03";
		const taskDueToday = { id: 1, text: "Due Today", date: "2026-11-03", completed: false };
		const taskDueTomorrow = { id: 2, text: "Due Tomorrow", date: "2026-11-04", completed: false };

		const result = migrateScheduledTasks([taskDueToday, taskDueTomorrow], [], today);
		assert.equal(result.activatedCount, 1);
		assert.equal(result.updatedDaily[0].text, "Due Today");
		assert.equal(result.updatedScheduled[0].text, "Due Tomorrow");
	});

	await t.test("2.4: Accumulation of multiple past-due tasks all activate together", () => {
		const today = "2026-11-03";
		const pastTasks = [
			{ id: 1, text: "Task 1", date: "2026-10-01", completed: false },
			{ id: 2, text: "Task 2", date: "2026-10-15", completed: false },
			{ id: 3, text: "Task 3", date: "2026-11-01", completed: false },
			{ id: 4, text: "Task 4", date: "2026-11-02", completed: false },
			{ id: 5, text: "Task 5", date: "2026-11-03", completed: false }
		];

		const result = migrateScheduledTasks(pastTasks, [], today);
		assert.equal(result.activatedCount, 5, "All 5 accumulated past-due tasks activate");
		assert.equal(result.updatedScheduled.length, 0);
	});

	await t.test("2.5: Extreme task text handling (unicode, symbols, long strings)", () => {
		const longText = "A".repeat(500);
		const unicodeText = "Tugas ⚡ STQA: AST & CI/CD 🚀 (Kerja Bareng Kak Agik & Kak Ica)";
		const tasks = [
			{ id: 1, text: longText, date: "2026-11-03", completed: false },
			{ id: 2, text: unicodeText, date: "2026-11-03", completed: false }
		];

		const result = migrateScheduledTasks(tasks, [], "2026-11-03");
		assert.equal(result.activatedCount, 2);
		assert.equal(result.updatedDaily[0].text.length, 500);
		assert.equal(result.updatedDaily[1].text, unicodeText);
	});

	await t.test("2.6: Stopwatch display formatting beyond 60 minutes", () => {
		const formatStopwatch = (ms) => {
			const totalSec = Math.floor(ms / 1000);
			const m = Math.floor(totalSec / 60);
			const s = totalSec % 60;
			const tenths = Math.floor((ms % 1000) / 100);
			return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${tenths}`;
		};

		assert.equal(formatStopwatch(0), "00:00.0");
		assert.equal(formatStopwatch(65400), "01:05.4");
		assert.equal(formatStopwatch(3661500), "61:01.5");
	});
});
