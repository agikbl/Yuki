import test from "node:test";
import assert from "node:assert/strict";
import { formatUrgentBubble } from "../harness/oracle-models.mjs";

test("Tier 2 - Urgent Task Indicator Boundaries & Corner Cases", async (t) => {
	await t.test("2.1: Exactly 0 urgent tasks hides bubble completely", () => {
		const b = formatUrgentBubble([]);
		assert.equal(b.visible, false);
		assert.equal(b.text, "");
		assert.equal(b.count, 0);
	});

	await t.test("2.2: Exactly 1 urgent task displays full task title format", () => {
		const tasks = [
			{ id: 1, title: "Laporan Jarkom Subnetting", urgency: "urgent", completed: false }
		];
		const b = formatUrgentBubble(tasks);
		assert.equal(b.visible, true);
		assert.equal(b.text, "🔴 Laporan Jarkom Subnetting");
		assert.equal(b.count, 1);
	});

	await t.test("2.3: Boundary transition at 2 urgent tasks switches to count format", () => {
		const tasks = [
			{ id: 1, title: "Tugas 1", urgency: "urgent", completed: false },
			{ id: 2, title: "Tugas 2", urgency: "urgent", completed: false }
		];
		const b = formatUrgentBubble(tasks);
		assert.equal(b.visible, true);
		assert.equal(b.text, "🔴 2 tugas");
		assert.equal(b.count, 2);
	});

	await t.test(
		"2.4: Large counts (10, 50, 99+ urgent tasks) format correctly without truncation",
		() => {
			const makeTasks = (n) =>
				Array.from({ length: n }, (_, i) => ({
					id: i + 1,
					title: `Task ${i + 1}`,
					urgency: "urgent",
					completed: false
				}));

			assert.equal(formatUrgentBubble(makeTasks(10)).text, "🔴 10 tugas");
			assert.equal(formatUrgentBubble(makeTasks(50)).text, "🔴 50 tugas");
			assert.equal(formatUrgentBubble(makeTasks(99)).text, "🔴 99 tugas");
			assert.equal(formatUrgentBubble(makeTasks(100)).text, "🔴 100 tugas");
		}
	);

	await t.test("2.5: Extremely long single task title retains 🔴 prefix", () => {
		const longTitle =
			"Analisis Arsitektur Sistem Terdistribusi dan High-Throughput API dengan Circuit Breakers pada Jaringan Skala Besar";
		const tasks = [{ id: 1, title: longTitle, urgency: "urgent", completed: false }];
		const b = formatUrgentBubble(tasks);
		assert.equal(b.visible, true);
		assert.ok(b.text.startsWith("🔴 "));
		assert.ok(b.text.includes(longTitle));
	});

	await t.test(
		"2.6: Urgent status alteration from soon/relaxed to urgent triggers bubble appearance",
		() => {
			const task = { id: 1, title: "Tugas Kalkulus", urgency: "soon", completed: false };
			assert.equal(formatUrgentBubble([task]).visible, false);

			// Escalate to urgent
			task.urgency = "urgent";
			const b = formatUrgentBubble([task]);
			assert.equal(b.visible, true);
			assert.equal(b.text, "🔴 Tugas Kalkulus");
		}
	);

	await t.test("2.7: Deleting urgent tasks dynamically updates bubble state", () => {
		let tasks = [
			{ id: 1, title: "Task 1", urgency: "urgent", completed: false },
			{ id: 2, title: "Task 2", urgency: "urgent", completed: false }
		];
		assert.equal(formatUrgentBubble(tasks).text, "🔴 2 tugas");

		// Delete task 2
		tasks = tasks.filter((t) => t.id !== 2);
		assert.equal(formatUrgentBubble(tasks).text, "🔴 Task 1");

		// Delete task 1
		tasks = tasks.filter((t) => t.id !== 1);
		assert.equal(formatUrgentBubble(tasks).visible, false);
	});
});
