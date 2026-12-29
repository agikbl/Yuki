/**
 * Date-Linked To-Do Scheduling & Storage Utility
 * Manages dual-store tasks (active daily checklist `yuki_todo_tasks` and future/historical `yuki_scheduled_tasks`),
 * provides local-time parsing, deterministic academic deadline resolution, incremental persistence,
 * and unified calendar indicator dot aggregation.
 */

import {
	AcademicTask,
	DEFAULT_TASKS as DEFAULT_ACADEMIC_TASKS
} from "../components/nusa/TaskTracker";

export interface TodoTask {
	id: number;
	text: string;
	completed: boolean;
	date?: string; // Canonical ISO date YYYY-MM-DD
	createdAt?: number;
}

export interface ScheduledTask {
	id: number;
	text: string;
	completed: boolean;
	date: string; // Canonical ISO date YYYY-MM-DD
	createdAt: number;
}

/**
 * Robust local date string formatter. Formats Date to YYYY-MM-DD using
 * local time methods to avoid UTC offset shifts (e.g., UTC+7 WIB).
 */
export const getLocalDateString = (d: Date = new Date()): string => {
	const year = d.getFullYear();
	const month = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
};

/**
 * Formats a canonical YYYY-MM-DD string into an Indonesian short display format
 * (e.g. "Sel, 3 Nov 2026").
 */
export const formatDisplayDate = (dateStr: string): string => {
	const parts = dateStr.split("-").map(Number);
	if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
	const [y, m, d] = parts;
	const dateObj = new Date(y, m - 1, d);
	return dateObj.toLocaleDateString("id-ID", {
		weekday: "short",
		day: "numeric",
		month: "short",
		year: "numeric"
	});
};

/**
 * Retrieves daily active tasks from `yuki_todo_tasks` (with legacy fallback).
 */
export const getDailyTasks = (): TodoTask[] => {
	try {
		const saved =
			localStorage.getItem("yuki_todo_tasks") || localStorage.getItem("nusa_todo_tasks");
		return saved ? JSON.parse(saved) : [];
	} catch {
		return [];
	}
};

/**
 * Saves active daily tasks to `yuki_todo_tasks` and dispatches `yuki-todo-updated`.
 */
export const saveDailyTasks = (tasks: TodoTask[]): void => {
	try {
		localStorage.setItem("yuki_todo_tasks", JSON.stringify(tasks));
	} catch (e) {
		console.warn("Failed to save daily tasks:", e);
	}
	window.dispatchEvent(new CustomEvent("yuki-todo-updated", { detail: { count: tasks.length } }));
};

/**
 * Retrieves scheduled & historical date tasks from `yuki_scheduled_tasks`.
 */
export const getScheduledTasks = (): ScheduledTask[] => {
	try {
		const saved = localStorage.getItem("yuki_scheduled_tasks");
		return saved ? JSON.parse(saved) : [];
	} catch {
		return [];
	}
};

/**
 * Saves scheduled tasks and dispatches `yuki-scheduled-updated`.
 */
export const saveScheduledTasks = (tasks: ScheduledTask[]): void => {
	try {
		localStorage.setItem("yuki_scheduled_tasks", JSON.stringify(tasks));
	} catch (e) {
		console.warn("Failed to save scheduled tasks:", e);
	}
	window.dispatchEvent(
		new CustomEvent("yuki-scheduled-updated", { detail: { count: tasks.length } })
	);
};

// ==========================================
// Academic Task Integration & Date Resolution
// ==========================================

/**
 * Resolves an AcademicTask's due date to a canonical ISO string ("YYYY-MM-DD").
 * Checks `task.date` first, then deterministically parses relative and human-friendly
 * expressions in `task.due` ("Hari Ini", "Besok", "X hari lagi", "DD Mon [YYYY]").
 */
export const resolveAcademicTaskDate = (task: AcademicTask): string => {
	if (task.date && /^\d{4}-\d{2}-\d{2}$/.test(task.date)) {
		return task.date;
	}

	const due = (task.due || "").trim();
	if (!due) return "";

	const now = new Date();

	// 1. "Hari Ini" / "Hari ini, 23:59"
	if (/^hari\s*ini/i.test(due)) {
		return getLocalDateString(now);
	}

	// 2. "Besok" / "Besok, 17:00"
	if (/^besok/i.test(due)) {
		const tomorrow = new Date(now);
		tomorrow.setDate(tomorrow.getDate() + 1);
		return getLocalDateString(tomorrow);
	}

	// 3. "X hari lagi" / "3 hari lagi, 23:59"
	const relMatch = due.match(/^(\d+)\s+hari\s+lagi/i);
	if (relMatch) {
		const days = parseInt(relMatch[1], 10);
		const target = new Date(now);
		target.setDate(target.getDate() + days);
		return getLocalDateString(target);
	}

	// 4. ISO formatted "YYYY-MM-DD" inside due
	const isoMatch = due.match(/^(\d{4}-\d{2}-\d{2})/);
	if (isoMatch) {
		return isoMatch[1];
	}

	// 5. "DD Mon [YYYY]" e.g. "15 Nov", "15 Nov, 23:59", "5 Des 2026"
	const dateMatch = due.match(/^(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/i);
	if (dateMatch) {
		const day = parseInt(dateMatch[1], 10);
		const mStr = dateMatch[2].toLowerCase();
		const explicitYear = dateMatch[3] ? parseInt(dateMatch[3], 10) : now.getFullYear();

		const monthMap: Record<string, number> = {
			jan: 0,
			feb: 1,
			mar: 2,
			apr: 3,
			mei: 4,
			may: 4,
			jun: 5,
			jul: 6,
			ags: 7,
			aug: 7,
			sep: 8,
			okt: 9,
			oct: 9,
			nov: 10,
			des: 11,
			dec: 11
		};

		const prefix = mStr.slice(0, 3);
		if (prefix in monthMap) {
			const monthIdx = monthMap[prefix];
			const mm = String(monthIdx + 1).padStart(2, "0");
			const dd = String(day).padStart(2, "0");
			return `${explicitYear}-${mm}-${dd}`;
		}
	}

	return "";
};

/**
 * Resolves the time string (HH:mm) for an academic task, checking `task.time` first,
 * or extracting from `task.due`.
 */
export const resolveAcademicTaskTime = (task: AcademicTask): string => {
	if (task.time && /^\d{1,2}:\d{2}$/.test(task.time)) {
		return task.time;
	}
	const timeMatch = (task.due || "").match(/(\d{1,2}:\d{2})/);
	return timeMatch ? timeMatch[1] : "";
};

/**
 * Retrieves academic tasks matching a specific date string ("YYYY-MM-DD").
 * Falls back to default academic tasks if `yuki_academic_tasks` has not been initialized.
 */
export const getAcademicTasksForDate = (dateStr: string): AcademicTask[] => {
	try {
		const raw = localStorage.getItem("yuki_academic_tasks");
		const tasks: AcademicTask[] = raw ? JSON.parse(raw) : DEFAULT_ACADEMIC_TASKS;
		if (!Array.isArray(tasks)) return [];
		return tasks.filter((t) => resolveAcademicTaskDate(t) === dateStr);
	} catch {
		return [];
	}
};

/**
 * Toggles completion status of an academic task by ID, updating localStorage and
 * dispatching both `yuki-urgent-tasks-updated` and `yuki-academic-updated`.
 */
export const toggleAcademicTask = (id: number): void => {
	try {
		const raw = localStorage.getItem("yuki_academic_tasks");
		const tasks: AcademicTask[] = raw ? JSON.parse(raw) : [...DEFAULT_ACADEMIC_TASKS];
		if (!Array.isArray(tasks)) return;
		const updated = tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));
		localStorage.setItem("yuki_academic_tasks", JSON.stringify(updated));
		window.dispatchEvent(new CustomEvent("yuki-urgent-tasks-updated"));
		window.dispatchEvent(new CustomEvent("yuki-academic-updated"));
	} catch (e) {
		console.warn("Failed to toggle academic task:", e);
	}
};

// ==========================================
// Incremental Persistent Daily To-Do Storage
// ==========================================

/**
 * Gets tasks associated with a specific date.
 * Non-destructive: queries both `yuki_scheduled_tasks` and `yuki_todo_tasks` for `dateStr`.
 * Items for past/completed dates are preserved and never cleared or lost.
 */
export const getTasksForDate = (dateStr: string): TodoTask[] => {
	const todayStr = getLocalDateString();
	const scheduled = getScheduledTasks();
	const daily = getDailyTasks();

	const matchedScheduled = scheduled.filter((t) => t.date === dateStr);
	const matchedDaily = daily.filter((t) => {
		if (t.date) return t.date === dateStr;
		// Undated daily tasks are associated with today
		return dateStr === todayStr;
	});

	const map = new Map<number, TodoTask>();

	// Scheduled tasks retain their explicit date records
	for (const s of matchedScheduled) {
		map.set(s.id, {
			id: s.id,
			text: s.text,
			completed: s.completed,
			date: s.date,
			createdAt: s.createdAt
		});
	}

	// Daily tasks overlay (preserving date and latest completed status)
	for (const d of matchedDaily) {
		if (map.has(d.id)) {
			const existing = map.get(d.id)!;
			map.set(d.id, {
				...existing,
				text: d.text,
				completed: d.completed,
				date: d.date || existing.date || dateStr
			});
		} else {
			map.set(d.id, {
				id: d.id,
				text: d.text,
				completed: d.completed,
				date: d.date || dateStr,
				createdAt: d.createdAt
			});
		}
	}

	return Array.from(map.values());
};

/**
 * Adds a new task for a specific date.
 * Persists the task into `yuki_scheduled_tasks` with `date: dateStr` so historical
 * and future dates are permanently preserved. If `dateStr === todayStr`, also
 * adds to `yuki_todo_tasks` for the active notch view.
 */
export const addTaskForDate = (text: string, dateStr: string): TodoTask => {
	const trimmed = text.trim();
	const todayStr = getLocalDateString();
	const id = Date.now() + Math.floor(Math.random() * 1000);
	const createdAt = Date.now();

	const newTask: TodoTask = {
		id,
		text: trimmed,
		completed: false,
		date: dateStr,
		createdAt
	};

	// If date is today, save into daily checklist
	if (dateStr === todayStr) {
		const daily = getDailyTasks();
		saveDailyTasks([...daily, newTask]);
	}

	// Always save to scheduled tasks to ensure incremental date-keyed persistence
	const scheduled = getScheduledTasks();
	const newScheduled: ScheduledTask = {
		id,
		text: trimmed,
		completed: false,
		date: dateStr,
		createdAt
	};
	saveScheduledTasks([...scheduled, newScheduled]);

	return newTask;
};

/**
 * Toggles completion status of a task on a specific date.
 * Updates both daily and scheduled storage locations without wiping.
 */
export const toggleTaskForDate = (id: number, _dateStr: string): void => {
	const daily = getDailyTasks();
	let dailyChanged = false;
	const updatedDaily = daily.map((t) => {
		if (t.id === id) {
			dailyChanged = true;
			return { ...t, completed: !t.completed };
		}
		return t;
	});
	if (dailyChanged) {
		saveDailyTasks(updatedDaily);
	}

	const scheduled = getScheduledTasks();
	let scheduledChanged = false;
	const updatedScheduled = scheduled.map((t) => {
		if (t.id === id) {
			scheduledChanged = true;
			return { ...t, completed: !t.completed };
		}
		return t;
	});
	if (scheduledChanged) {
		saveScheduledTasks(updatedScheduled);
	}
};

/**
 * Deletes a task on a specific date from both stores.
 */
export const deleteTaskForDate = (id: number, _dateStr: string): void => {
	const daily = getDailyTasks();
	if (daily.some((t) => t.id === id)) {
		saveDailyTasks(daily.filter((t) => t.id !== id));
	}

	const scheduled = getScheduledTasks();
	if (scheduled.some((t) => t.id === id)) {
		saveScheduledTasks(scheduled.filter((t) => t.id !== id));
	}
};

/**
 * Returns a Set of canonical date strings ("YYYY-MM-DD") that contain tasks,
 * combining scheduled to-dos, active daily to-dos, and academic deadlines.
 * Used to render indicator dots on calendar cells.
 */
export const getDatesWithTasks = (): Set<string> => {
	const dates = new Set<string>();

	// 1. Scheduled to-dos
	const scheduled = getScheduledTasks();
	for (const t of scheduled) {
		if (t.date) {
			dates.add(t.date);
		}
	}

	// 2. Daily to-dos
	const daily = getDailyTasks();
	for (const t of daily) {
		if (t.date) {
			dates.add(t.date);
		} else {
			dates.add(getLocalDateString());
		}
	}

	// 3. Academic deadlines
	try {
		const raw = localStorage.getItem("yuki_academic_tasks");
		const academicList: AcademicTask[] = raw ? JSON.parse(raw) : DEFAULT_ACADEMIC_TASKS;
		if (Array.isArray(academicList)) {
			for (const task of academicList) {
				const d = resolveAcademicTaskDate(task);
				if (d) {
					dates.add(d);
				}
			}
		}
	} catch {}

	return dates;
};

/**
 * Activates due scheduled tasks for today into `yuki_todo_tasks` without
 * destroying scheduled history in `yuki_scheduled_tasks`.
 *
 * @returns number of newly activated tasks
 */
export const activateDueScheduledTasks = (): number => {
	const todayStr = getLocalDateString();
	const scheduled = getScheduledTasks();
	if (scheduled.length === 0) return 0;

	// Find tasks scheduled on or before today that are not completed
	const dueTasks = scheduled.filter((t) => t.date <= todayStr && !t.completed);
	if (dueTasks.length === 0) return 0;

	// IMPORTANT: Do NOT delete from yuki_scheduled_tasks!
	// Past and completed dates retain their full task history in yuki_scheduled_tasks.

	const daily = getDailyTasks();
	const existingDailyIds = new Set(daily.map((t) => t.id));
	const newDailyTasks: TodoTask[] = [];

	for (const t of dueTasks) {
		if (!existingDailyIds.has(t.id)) {
			existingDailyIds.add(t.id);
			newDailyTasks.push({
				id: t.id,
				text: t.text,
				completed: t.completed ?? false,
				date: t.date,
				createdAt: t.createdAt
			});
		}
	}

	if (newDailyTasks.length > 0) {
		const updatedDaily = [...daily, ...newDailyTasks];
		saveDailyTasks(updatedDaily);
	}

	return newDailyTasks.length;
};
