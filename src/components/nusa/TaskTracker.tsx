import React, { useState, useEffect } from "react";
import { Plus, Check, Trash2, Clock, ArrowLeft, Bell } from "lucide-react";
import { StartFocusButton } from "./StartFocusButton";
import "./nusa.css";

export interface AcademicTask {
	id: number;
	course: string;
	title: string;
	due: string;
	date?: string;
	time?: string;
	urgency: "urgent" | "soon" | "relaxed";
	completed: boolean;
}

export const DEFAULT_TASKS: AcademicTask[] = [
	{
		id: 1,
		course: "STQA",
		title: "Kerja Tugas 3: AST & Static Analysis",
		due: "Hari Ini, 23:59",
		time: "23:59",
		urgency: "urgent",
		completed: false
	},
	{
		id: 2,
		course: "Jarkom",
		title: "Laporan Praktikum Subnetting CIDR",
		due: "Besok, 17:00",
		time: "17:00",
		urgency: "soon",
		completed: false
	},
	{
		id: 3,
		course: "Basis Data",
		title: "Normalisasi Skema 3NF & Query Toko",
		due: "3 hari lagi, 23:59",
		time: "23:59",
		urgency: "relaxed",
		completed: false
	}
];

export interface TaskTrackerProps {
	onClose?: () => void;
	onCountChange?: (count: number) => void;
	onAddingChange?: (isAdding: boolean) => void;
}

export const TaskTracker: React.FC<TaskTrackerProps> = ({
	onClose,
	onCountChange,
	onAddingChange
}) => {
	const [tasks, setTasks] = useState<AcademicTask[]>(() => {
		try {
			const saved = localStorage.getItem("yuki_academic_tasks");
			return saved ? JSON.parse(saved) : DEFAULT_TASKS;
		} catch {
			return DEFAULT_TASKS;
		}
	});

	const [filter, setFilter] = useState<"all" | "urgent" | "done">("all");
	const [isAdding, setIsAdding] = useState(false);
	const [newCourse, setNewCourse] = useState("");
	const [newTitle, setNewTitle] = useState("");

	useEffect(() => {
		onAddingChange?.(isAdding);
	}, [isAdding, onAddingChange]);

	// Alarm style date & time picker states
	const getTomorrowIso = () => {
		const d = new Date();
		d.setDate(d.getDate() + 1);
		return d.toISOString().slice(0, 10);
	};

	const [deadlineDate, setDeadlineDate] = useState<string>(getTomorrowIso);
	const [deadlineTime, setDeadlineTime] = useState<string>("23:59");
	const [newUrgency, setNewUrgency] = useState<"urgent" | "soon" | "relaxed">("soon");

	useEffect(() => {
		const activeCount = tasks.filter((t) => !t.completed).length;
		onCountChange?.(activeCount);
	}, [tasks, onCountChange]);

	useEffect(() => {
		try {
			if (!localStorage.getItem("yuki_academic_tasks")) {
				localStorage.setItem("yuki_academic_tasks", JSON.stringify(tasks));
			}
			window.dispatchEvent(new CustomEvent("yuki-urgent-tasks-updated"));
		} catch (e) {
			console.warn("Failed to initialize academic tasks persistence:", e);
		}

		const handleSync = () => {
			try {
				const saved = localStorage.getItem("yuki_academic_tasks");
				if (saved) {
					setTasks(JSON.parse(saved));
				}
			} catch {}
		};

		window.addEventListener("storage", handleSync);
		window.addEventListener("yuki-academic-updated", handleSync);
		window.addEventListener("yuki-urgent-tasks-updated", handleSync);
		return () => {
			window.removeEventListener("storage", handleSync);
			window.removeEventListener("yuki-academic-updated", handleSync);
			window.removeEventListener("yuki-urgent-tasks-updated", handleSync);
		};
	}, []);

	const saveTasks = (updated: AcademicTask[]) => {
		setTasks(updated);
		try {
			localStorage.setItem("yuki_academic_tasks", JSON.stringify(updated));
			window.dispatchEvent(new CustomEvent("yuki-urgent-tasks-updated"));
			window.dispatchEvent(new CustomEvent("yuki-academic-updated"));
		} catch (e) {
			console.warn("Failed to save academic tasks:", e);
		}
	};

	const toggleTask = (id: number) => {
		const updated = tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));
		saveTasks(updated);
	};

	const deleteTask = (id: number) => {
		saveTasks(tasks.filter((t) => t.id !== id));
	};

	// Format alarm date + time into concise student-friendly string
	const formatDeadline = (dateStr: string, timeStr: string): string => {
		const timeFormatted = timeStr || "23:59";
		if (!dateStr) return timeFormatted;
		const now = new Date();
		const todayStr = now.toISOString().slice(0, 10);
		const tomorrow = new Date(now);
		tomorrow.setDate(tomorrow.getDate() + 1);
		const tomorrowStr = tomorrow.toISOString().slice(0, 10);

		if (dateStr === todayStr) {
			return `Hari Ini, ${timeFormatted}`;
		} else if (dateStr === tomorrowStr) {
			return `Besok, ${timeFormatted}`;
		} else {
			const parts = dateStr.split("-");
			if (parts.length === 3) {
				const months = [
					"Jan",
					"Feb",
					"Mar",
					"Apr",
					"Mei",
					"Jun",
					"Jul",
					"Ags",
					"Sep",
					"Okt",
					"Nov",
					"Des"
				];
				const monthIdx = parseInt(parts[1], 10) - 1;
				const day = parts[2];
				return `${day} ${months[monthIdx] || parts[1]}, ${timeFormatted}`;
			}
			return `${dateStr}, ${timeFormatted}`;
		}
	};

	const handleSetRelativeDate = (daysAhead: number) => {
		const d = new Date();
		d.setDate(d.getDate() + daysAhead);
		setDeadlineDate(d.toISOString().slice(0, 10));
	};

	const handleAddTask = (e: React.FormEvent) => {
		e.preventDefault();
		if (!newTitle.trim()) return;

		const formattedDue = formatDeadline(deadlineDate, deadlineTime);

		const newTask: AcademicTask = {
			id: Date.now(),
			course: newCourse.trim() || "Kuliah",
			title: newTitle.trim(),
			due: formattedDue,
			date: deadlineDate,
			time: deadlineTime,
			urgency: newUrgency,
			completed: false
		};

		saveTasks([newTask, ...tasks]);
		setNewCourse("");
		setNewTitle("");
		setDeadlineDate(getTomorrowIso());
		setDeadlineTime("23:59");
		setNewUrgency("soon");
		setIsAdding(false);
	};

	const activeTasks = tasks.filter((t) => !t.completed);
	const doneTasks = tasks.filter((t) => t.completed);

	const filteredTasks = tasks.filter((t) => {
		if (filter === "urgent") return !t.completed && t.urgency === "urgent";
		if (filter === "done") return t.completed;
		return true;
	});

	return (
		<div className="task-tracker-root">
			{/* Header Bar */}
			<div className="task-tracker-header">
				<div className="header-left">
					{onClose && (
						<button className="tt-back-btn" onClick={onClose} title="Kembali ke Menu Utama">
							<ArrowLeft size={14} />
						</button>
					)}
					<span className="tt-header-title">Tugas & Deadline</span>
					<span className="tt-header-badge">{activeTasks.length} Aktif</span>
				</div>

				<div className="header-actions">
					{!isAdding ? (
						<button
							className="tt-add-btn"
							onClick={() => setIsAdding(true)}
							title="Tambah Tugas Kuliah"
						>
							<Plus size={13} strokeWidth={2.5} />
							<span>Tambah</span>
						</button>
					) : (
						<button className="tt-cancel-btn" onClick={() => setIsAdding(false)} title="Batal">
							Batal
						</button>
					)}
				</div>
			</div>

			{/* Filter Tabs */}
			{!isAdding && (
				<div className="tt-filters-row">
					<button
						className={`tt-filter-pill ${filter === "all" ? "active" : ""}`}
						onClick={() => setFilter("all")}
					>
						Semua ({tasks.length})
					</button>
					<button
						className={`tt-filter-pill urgent-filter ${filter === "urgent" ? "active" : ""}`}
						onClick={() => setFilter("urgent")}
					>
						<span className="tt-filter-dot dot-red" />
						<span>({tasks.filter((t) => !t.completed && t.urgency === "urgent").length})</span>
					</button>
					<button
						className={`tt-filter-pill ${filter === "done" ? "active" : ""}`}
						onClick={() => setFilter("done")}
					>
						Selesai ({doneTasks.length})
					</button>
				</div>
			)}

			{/* Add Task Form Mode */}
			{isAdding ? (
				<form className="tt-add-form" onSubmit={handleAddTask}>
					<div className="tt-form-grid">
						<input
							type="text"
							className="tt-input"
							placeholder="Mata Kuliah (misal: STQA, Jarkom)"
							value={newCourse}
							onChange={(e) => setNewCourse(e.target.value)}
							autoFocus
						/>
						<input
							type="text"
							className="tt-input"
							placeholder="Judul / Deskripsi Tugas Kuliah..."
							value={newTitle}
							onChange={(e) => setNewTitle(e.target.value)}
							required
						/>
					</div>

					{/* Alarm-style Date & Time Picker */}
					<div className="tt-alarm-box">
						<div className="tt-alarm-header">
							<span className="tt-alarm-title">
								<Bell size={11} className="text-cyan" />
								<span>Deadline (Alarm)</span>
							</span>
							<span className="tt-alarm-preview">{formatDeadline(deadlineDate, deadlineTime)}</span>
						</div>

						<div className="tt-alarm-inputs-row">
							<div className="tt-alarm-field">
								<input
									type="date"
									className="tt-alarm-input"
									value={deadlineDate}
									onChange={(e) => setDeadlineDate(e.target.value)}
									title="Pilih Tanggal Deadline"
								/>
							</div>
							<div className="tt-alarm-field">
								<input
									type="time"
									className="tt-alarm-input tt-time-digit"
									value={deadlineTime}
									onChange={(e) => setDeadlineTime(e.target.value)}
									title="Set Jam Deadline (Alarm)"
								/>
							</div>
						</div>

						<div className="tt-alarm-presets-row">
							<div className="tt-preset-group">
								<button
									type="button"
									className="tt-preset-pill"
									onClick={() => handleSetRelativeDate(0)}
								>
									Hari Ini
								</button>
								<button
									type="button"
									className="tt-preset-pill"
									onClick={() => handleSetRelativeDate(1)}
								>
									Besok
								</button>
								<button
									type="button"
									className="tt-preset-pill"
									onClick={() => handleSetRelativeDate(3)}
								>
									+3 Hari
								</button>
							</div>
							<div className="tt-preset-group">
								<button
									type="button"
									className="tt-preset-pill"
									onClick={() => setDeadlineTime("23:59")}
								>
									23:59
								</button>
								<button
									type="button"
									className="tt-preset-pill"
									onClick={() => setDeadlineTime("17:00")}
								>
									17:00
								</button>
								<button
									type="button"
									className="tt-preset-pill"
									onClick={() => setDeadlineTime("12:00")}
								>
									12:00
								</button>
							</div>
						</div>
					</div>

					{/* 3 Color Urgency Selector - Tanpa Teks, Cukup 3 Warna */}
					<div className="tt-urgency-row">
						<div className="tt-urgency-colors">
							<button
								type="button"
								className={`urgency-dot-btn dot-red ${newUrgency === "urgent" ? "selected" : ""}`}
								onClick={() => setNewUrgency("urgent")}
								title="Tingkat Merah"
								aria-label="Tingkat Merah"
							/>
							<button
								type="button"
								className={`urgency-dot-btn dot-yellow ${newUrgency === "soon" ? "selected" : ""}`}
								onClick={() => setNewUrgency("soon")}
								title="Tingkat Kuning"
								aria-label="Tingkat Kuning"
							/>
							<button
								type="button"
								className={`urgency-dot-btn dot-green ${newUrgency === "relaxed" ? "selected" : ""}`}
								onClick={() => setNewUrgency("relaxed")}
								title="Tingkat Hijau"
								aria-label="Tingkat Hijau"
							/>
						</div>

						<button type="submit" className="tt-submit-btn">
							Simpan Tugas
						</button>
					</div>
				</form>
			) : (
				/* Task List View */
				<div className="tt-task-list">
					{filteredTasks.length === 0 ? (
						<div className="tt-empty-state">
							<Check size={24} className="tt-empty-icon" />
							<span>Tidak ada tugas di kategori ini</span>
						</div>
					) : (
						filteredTasks.map((task) => (
							<div
								key={task.id}
								className={`tt-task-card ${task.completed ? "is-completed" : ""} urgency-${task.urgency}`}
							>
								<button
									type="button"
									className={`tt-checkbox ${task.completed ? "checked" : ""}`}
									onClick={() => toggleTask(task.id)}
									title={task.completed ? "Tandai belum selesai" : "Tandai selesai"}
								>
									{task.completed && <Check size={11} strokeWidth={3} />}
								</button>

								<div className="tt-task-body">
									<div className="tt-task-topline">
										{/* 3 Warna Indicator tanpa teks */}
										<span className={`tt-dot-badge dot-${task.urgency}`} title={task.urgency} />
										<span className="tt-course-tag">{task.course}</span>
										<span className={`tt-due-tag ${task.urgency}`}>
											<Clock size={10} />
											{task.due}
										</span>
									</div>
									<span className="tt-task-title">{task.title}</span>
								</div>

								{!task.completed && (
									<StartFocusButton
										taskId={`academic-tracker-${task.id}`}
										taskTitle={task.title}
										size={11}
									/>
								)}

								<button
									type="button"
									className="tt-delete-btn"
									onClick={() => deleteTask(task.id)}
									title="Hapus tugas"
								>
									<Trash2 size={12} />
								</button>
							</div>
						))
					)}
				</div>
			)}
		</div>
	);
};

export default TaskTracker;
