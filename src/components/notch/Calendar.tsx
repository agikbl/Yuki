import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface CalendarProps {
	selectedDate: string | null;
	onSelectDate: (dateStr: string) => void;
	datesWithTasks: Set<string>;
	currentViewDate: Date;
	onMonthChange: (newDate: Date) => void;
}

export function Calendar({
	selectedDate,
	onSelectDate,
	datesWithTasks,
	currentViewDate,
	onMonthChange
}: CalendarProps) {
	const currentMonth = currentViewDate.getMonth();
	const currentYear = currentViewDate.getFullYear();
	const monthName = currentViewDate.toLocaleString("default", { month: "long" });

	const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();
	const startDay = new Date(currentYear, currentMonth, 1).getDay();

	const handlePrevMonth = (e: React.MouseEvent) => {
		e.stopPropagation();
		onMonthChange(new Date(currentYear, currentMonth - 1, 1));
	};

	const handleNextMonth = (e: React.MouseEvent) => {
		e.stopPropagation();
		onMonthChange(new Date(currentYear, currentMonth + 1, 1));
	};

	const days = [];
	for (let i = 0; i < startDay; i++) {
		days.push(<div key={`empty-${i}`} className="calendar-day empty" />);
	}

	const now = new Date();
	const isCurrentMonth = now.getMonth() === currentMonth && now.getFullYear() === currentYear;
	const todayDate = now.getDate();

	for (let i = 1; i <= totalDays; i++) {
		const mStr = String(currentMonth + 1).padStart(2, "0");
		const dStr = String(i).padStart(2, "0");
		const dateKey = `${currentYear}-${mStr}-${dStr}`;
		const isToday = isCurrentMonth && i === todayDate;
		const isSelected = selectedDate === dateKey;
		const hasTasks = datesWithTasks.has(dateKey);

		days.push(
			<button
				type="button"
				key={dateKey}
				className={`calendar-day ${isToday ? "today" : ""} ${isSelected ? "selected" : ""}`}
				onClick={() => onSelectDate(dateKey)}
			>
				<span className="calendar-day-num">{i}</span>
				{hasTasks && <span className="calendar-day-dot" aria-hidden="true" />}
			</button>
		);
	}

	return (
		<div className="calendar-container">
			<div className="calendar-header">
				<button
					type="button"
					className="calendar-nav-btn prev"
					onClick={handlePrevMonth}
					title="Bulan sebelumnya"
					aria-label="Bulan sebelumnya"
				>
					<ChevronLeft size={14} strokeWidth={2} />
				</button>
				<span className="month-year">
					{monthName} {currentYear}
				</span>
				<button
					type="button"
					className="calendar-nav-btn next"
					onClick={handleNextMonth}
					title="Bulan berikutnya"
					aria-label="Bulan berikutnya"
				>
					<ChevronRight size={14} strokeWidth={2} />
				</button>
			</div>
			<div className="calendar-grid">
				{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
					<div key={`${d}-${i}`} className="day-name">
						{d}
					</div>
				))}
				{days}
			</div>
		</div>
	);
}
