// Tasks flagged "urgent" and not yet done, read from the two places the app
// keeps them (academic tasks and the todo list).
//
// Lives here rather than in App.tsx so that file exports only its component:
// React Fast Refresh refuses to hot-update a module that mixes component and
// non-component exports, which forced a full reload on every edit.

export interface UrgentTaskItem {
	id: number | string;
	title: string;
	urgency?: string;
	completed?: boolean;
}

export const getIncompleteUrgentTasks = (): UrgentTaskItem[] => {
	const result: UrgentTaskItem[] = [];
	try {
		const academicRaw = localStorage.getItem("yuki_academic_tasks");
		if (academicRaw) {
			const parsed = JSON.parse(academicRaw);
			if (Array.isArray(parsed)) {
				for (const t of parsed) {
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
	} catch {}

	try {
		const todoRaw =
			localStorage.getItem("yuki_todo_tasks") || localStorage.getItem("nusa_todo_tasks");
		if (todoRaw) {
			const parsed = JSON.parse(todoRaw);
			if (Array.isArray(parsed)) {
				for (const t of parsed) {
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
		}
	} catch {}

	return result;
};
