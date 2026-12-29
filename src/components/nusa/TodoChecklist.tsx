import React, { useState, useEffect } from "react";
import { StartFocusButton } from "./StartFocusButton";

interface Props {
	onClose?: () => void;
	onCountChange?: (count: number) => void;
	onAddingChange?: (isAdding: boolean) => void;
}

interface TodoTask {
	id: number;
	text: string;
	completed: boolean;
}

const INITIAL_TASKS: TodoTask[] = [
	{ id: 1, text: "kerja tugas 3 STQA", completed: false },
	{ id: 2, text: "Lanjut desain + rebranding notch", completed: false }
];

export const TodoChecklist: React.FC<Props> = ({ onCountChange, onAddingChange }) => {
	const [tasks, setTasks] = useState<TodoTask[]>(() => {
		try {
			const saved =
				localStorage.getItem("yuki_todo_tasks") || localStorage.getItem("nusa_todo_tasks");
			return saved ? JSON.parse(saved) : INITIAL_TASKS;
		} catch {
			return INITIAL_TASKS;
		}
	});

	const [isAdding, setIsAdding] = useState(false);
	const [newText, setNewText] = useState("");

	useEffect(() => {
		onCountChange?.(tasks.length);
	}, [tasks.length, onCountChange]);

	const saveTasks = (newTasks: TodoTask[]) => {
		setTasks(newTasks);
		try {
			localStorage.setItem("yuki_todo_tasks", JSON.stringify(newTasks));
		} catch (e) {
			console.warn("Failed to save tasks:", e);
		}
		onCountChange?.(newTasks.length);
		window.dispatchEvent(
			new CustomEvent("yuki-todo-updated", { detail: { count: newTasks.length } })
		);
	};

	const toggleTask = (id: number) => {
		const updated = tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));
		saveTasks(updated);
	};

	const deleteTask = (id: number) => {
		const updated = tasks.filter((t) => t.id !== id);
		saveTasks(updated);
	};

	const clearCompleted = () => {
		saveTasks(tasks.filter((t) => !t.completed));
	};

	const handleFormSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (newText.trim()) {
			const updated = [...tasks, { id: Date.now(), text: newText.trim(), completed: false }];
			saveTasks(updated);
			setNewText("");
			setIsAdding(false);
			onAddingChange?.(false);
		}
	};

	const doneCount = tasks.filter((t) => t.completed).length;

	if (isAdding) {
		return (
			<div className="nusa-todo-container is-adding" onClick={(e) => e.stopPropagation()}>
				<div className="nusa-todo-header-title">
					Add To do <span className="nusa-todo-accent">List</span>
				</div>

				<form className="nusa-todo-add-form" onSubmit={handleFormSubmit}>
					<input
						type="text"
						className="nusa-todo-input"
						placeholder="Tulis tugas baru..."
						value={newText}
						onChange={(e) => setNewText(e.target.value)}
						autoFocus
					/>
					<div className="nusa-todo-actions">
						<button type="submit" className="nusa-todo-btn-add">
							+ Add
						</button>
						<button
							type="button"
							className="nusa-todo-btn-clear"
							onClick={() => {
								setIsAdding(false);
								setNewText("");
								onAddingChange?.(false);
							}}
						>
							Cancel
						</button>
					</div>
				</form>
			</div>
		);
	}

	return (
		<div className="nusa-todo-container" onClick={(e) => e.stopPropagation()}>
			<div className="nusa-todo-header-title">
				To do <span className="nusa-todo-accent">List</span>
			</div>

			<div className="nusa-todo-counter-row">
				<div className="nusa-todo-counter-box">
					<span className="nusa-todo-big-counter">
						{doneCount}/{tasks.length}
					</span>
					<div className="nusa-todo-counter-underline" />
				</div>
				<div className="nusa-todo-subtext">Tasks Done Today</div>
			</div>

			<div className="nusa-todo-actions">
				<button
					type="button"
					className="nusa-todo-btn-add"
					onClick={() => {
						setIsAdding(true);
						onAddingChange?.(true);
					}}
				>
					+ Add
				</button>
				<button
					type="button"
					className="nusa-todo-btn-clear"
					onClick={clearCompleted}
					title="Hapus tugas yang selesai"
				>
					Clear Done
				</button>
			</div>

			{tasks.length > 0 && (
				<div className="nusa-todo-list">
					{tasks.map((task) => (
						<div
							key={task.id}
							className={`nusa-todo-item ${task.completed ? "done" : ""}`}
							onClick={() => toggleTask(task.id)}
						>
							<div className={`nusa-todo-chk ${task.completed ? "checked" : ""}`}>
								{task.completed && (
									<svg
										viewBox="0 0 10 10"
										width="10"
										height="10"
										fill="none"
										stroke="var(--bloom-accent, #22c55e)"
										strokeWidth="2.4"
									>
										<path d="m2 5.2 2 2 4-4.4" />
									</svg>
								)}
							</div>
							<span className="nusa-todo-text">{task.text}</span>
							{!task.completed && (
								<StartFocusButton taskId={`todo-${task.id}`} taskTitle={task.text} size={10} />
							)}
							<button
								type="button"
								className="nusa-todo-delete-btn"
								onClick={(e) => {
									e.stopPropagation();
									deleteTask(task.id);
								}}
								title="Hapus tugas"
							>
								<svg
									viewBox="0 0 12 12"
									width="10"
									height="10"
									stroke="currentColor"
									strokeWidth="2"
								>
									<path d="M2 2l8 8M10 2L2 10" />
								</svg>
							</button>
						</div>
					))}
				</div>
			)}
		</div>
	);
};
