import React, { useState, useEffect, useCallback, useMemo } from "react";
import { GraduationCap, CheckSquare, Clock, Check, Trash2, SunMedium } from "lucide-react";
import { StartFocusButton } from "./StartFocusButton";
import { calculatePrayerTimes, getPrayerConfigFromStorage } from "../../services/prayerService";
import {
	TodoTask,
	getTasksForDate,
	addTaskForDate,
	toggleTaskForDate,
	deleteTaskForDate,
	getLocalDateString,
	formatDisplayDate,
	getAcademicTasksForDate,
	toggleAcademicTask,
	resolveAcademicTaskTime
} from "../../utils/todoSchedule";
import type { AcademicTask } from "./TaskTracker";
import "./CalendarAgenda.css";

interface CalendarAgendaProps {
	selectedDate: string;
	onBack: () => void;
	onTasksChange?: () => void;
}

export const CalendarAgenda: React.FC<CalendarAgendaProps> = ({
	selectedDate,
	onBack,
	onTasksChange
}) => {
	const [dailyTasks, setDailyTasks] = useState<TodoTask[]>(() => getTasksForDate(selectedDate));
	const [academicTasks, setAcademicTasks] = useState<AcademicTask[]>(() =>
		getAcademicTasksForDate(selectedDate)
	);
	const [inputText, setInputText] = useState("");

	const refreshAll = useCallback(() => {
		setDailyTasks(getTasksForDate(selectedDate));
		setAcademicTasks(getAcademicTasksForDate(selectedDate));
	}, [selectedDate]);

	useEffect(() => {
		refreshAll();
	}, [refreshAll]);

	useEffect(() => {
		const handleUpdate = () => {
			refreshAll();
		};
		window.addEventListener("yuki-todo-updated", handleUpdate);
		window.addEventListener("yuki-scheduled-updated", handleUpdate);
		window.addEventListener("yuki-urgent-tasks-updated", handleUpdate);
		window.addEventListener("yuki-academic-updated", handleUpdate);
		window.addEventListener("storage", handleUpdate);
		return () => {
			window.removeEventListener("yuki-todo-updated", handleUpdate);
			window.removeEventListener("yuki-scheduled-updated", handleUpdate);
			window.removeEventListener("yuki-urgent-tasks-updated", handleUpdate);
			window.removeEventListener("yuki-academic-updated", handleUpdate);
			window.removeEventListener("storage", handleUpdate);
		};
	}, [refreshAll]);

	const handleToggleAcademic = (id: number) => {
		toggleAcademicTask(id);
		refreshAll();
		onTasksChange?.();
	};

	const handleAddDaily = (e: React.FormEvent) => {
		e.preventDefault();
		if (!inputText.trim()) return;

		addTaskForDate(inputText, selectedDate);
		setInputText("");
		refreshAll();
		onTasksChange?.();
	};

	const handleToggleDaily = (id: number) => {
		toggleTaskForDate(id, selectedDate);
		refreshAll();
		onTasksChange?.();
	};

	const handleDeleteDaily = (id: number) => {
		deleteTaskForDate(id, selectedDate);
		refreshAll();
		onTasksChange?.();
	};

	const todayStr = getLocalDateString();
	const isToday = selectedDate === todayStr;
	const isPast = selectedDate < todayStr;
	const formattedDate = formatDisplayDate(selectedDate);
	const dailyDoneCount = dailyTasks.filter((t) => t.completed).length;

	const prayerSchedule = useMemo(() => {
		try {
			const [y, m, d] = selectedDate.split("-").map(Number);
			const targetDate = new Date(y, m - 1, d, 12, 0, 0);
			const cfg = getPrayerConfigFromStorage();
			return calculatePrayerTimes(targetDate, cfg);
		} catch {
			return null;
		}
	}, [selectedDate]);

	return (
		<div className="agenda-view" onClick={(e) => e.stopPropagation()}>
			<div className="agenda-header">
				<div className="agenda-title-wrap">
					<div className="agenda-date-text" title={formattedDate}>
						{formattedDate}
					</div>
					<span className={`agenda-badge ${isToday ? "today" : isPast ? "past" : "scheduled"}`}>
						{isToday ? "Hari Ini" : isPast ? "Selesai" : "Terjadwal"}
					</span>
				</div>
				<button type="button" className="agenda-back-btn" onClick={onBack} title="Kembali ke Timer">
					← Timer
				</button>
			</div>

			<div className="agenda-scroll-container">
				{/* Section 0: Waktu Shalat & Ibadah Offline */}
				{prayerSchedule && (
					<div className="agenda-section prayer-agenda-section">
						<div className="agenda-section-header">
							<span className="agenda-section-title">
								<SunMedium size={11} />
								<span>Jadwal Shalat ({prayerSchedule.cityName})</span>
							</span>
							<span className="agenda-section-count">
								{isToday ? `Next: ${prayerSchedule.nextPrayer.name}` : "Offline"}
							</span>
						</div>
						<div className="agenda-prayer-grid">
							{[
								{ label: "Imsak", time: prayerSchedule.imsak },
								{ label: "Subuh", time: prayerSchedule.fajr },
								{ label: "Dhuha", time: prayerSchedule.dhuha },
								{ label: "Zuhur", time: prayerSchedule.dhuhr },
								{ label: "Ashar", time: prayerSchedule.asr },
								{ label: "Maghrib", time: prayerSchedule.maghrib },
								{ label: "Isya", time: prayerSchedule.isha }
							].map((p) => {
								const isNext =
									isToday && prayerSchedule.nextPrayer.name.toLowerCase() === p.label.toLowerCase();
								return (
									<div key={p.label} className={`agenda-prayer-chip ${isNext ? "is-next" : ""}`}>
										<span className="agenda-prayer-name">{p.label}</span>
										<span className="agenda-prayer-time">{p.time}</span>
									</div>
								);
							})}
						</div>
					</div>
				)}

				{/* Section 1: Academic Tasks & Deadlines */}
				<div className="agenda-section">
					<div className="agenda-section-header">
						<span className="agenda-section-title">
							<GraduationCap size={11} />
							<span>Tugas & Deadline</span>
						</span>
						<span className="agenda-section-count">{academicTasks.length}</span>
					</div>

					<div className="agenda-academic-list">
						{academicTasks.length === 0 ? (
							<div className="agenda-academic-empty">Tidak ada deadline akademik</div>
						) : (
							academicTasks.map((task) => {
								const taskTime = resolveAcademicTaskTime(task);
								return (
									<div
										key={task.id}
										className={`agenda-academic-item ${task.completed ? "completed" : ""} urgency-${task.urgency}`}
										onClick={() => handleToggleAcademic(task.id)}
									>
										<div className={`agenda-task-chk ${task.completed ? "checked" : ""}`}>
											{task.completed && <Check size={10} strokeWidth={2.5} />}
										</div>
										<div className="agenda-academic-info">
											<div className="agenda-academic-top">
												<span className={`agenda-urgency-dot dot-${task.urgency}`} />
												<span className="agenda-course-tag">{task.course}</span>
												{taskTime && (
													<span className="agenda-time-tag">
														<Clock size={9} />
														{taskTime}
													</span>
												)}
											</div>
											<span className="agenda-academic-title">{task.title}</span>
										</div>
										{!task.completed && (
											<StartFocusButton
												taskId={`academic-${task.id}`}
												taskTitle={task.title}
												size={10}
											/>
										)}
									</div>
								);
							})
						)}
					</div>
				</div>

				{/* Section 2: Daily To-Dos */}
				<div className="agenda-section">
					<div className="agenda-section-header">
						<span className="agenda-section-title">
							<CheckSquare size={11} />
							<span>To-Do Harian</span>
						</span>
						<span className="agenda-section-count">
							{dailyDoneCount}/{dailyTasks.length}
						</span>
					</div>

					<form className="agenda-add-form" onSubmit={handleAddDaily}>
						<input
							type="text"
							className="agenda-input"
							placeholder="Tambah agenda..."
							value={inputText}
							onChange={(e) => setInputText(e.target.value)}
						/>
						<button type="submit" className="agenda-add-btn">
							+ Add
						</button>
					</form>

					<div className="agenda-task-list">
						{dailyTasks.length === 0 ? (
							<div className="agenda-empty">Belum ada agenda untuk tanggal ini</div>
						) : (
							dailyTasks.map((task) => (
								<div
									key={task.id}
									className={`agenda-task-item ${task.completed ? "completed" : ""}`}
									onClick={() => handleToggleDaily(task.id)}
								>
									<div className={`agenda-task-chk ${task.completed ? "checked" : ""}`}>
										{task.completed && <Check size={10} strokeWidth={2.5} />}
									</div>
									<span className="agenda-task-text" title={task.text}>
										{task.text}
									</span>
									{!task.completed && (
										<StartFocusButton taskId={`daily-${task.id}`} taskTitle={task.text} size={10} />
									)}
									<button
										type="button"
										className="agenda-delete-btn"
										onClick={(e) => {
											e.stopPropagation();
											handleDeleteDaily(task.id);
										}}
										title="Hapus agenda"
									>
										<Trash2 size={10} />
									</button>
								</div>
							))
						)}
					</div>
				</div>
			</div>
		</div>
	);
};

export default CalendarAgenda;
