import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play, RotateCcw } from "lucide-react";
import { getDatesWithTasks } from "../../utils/todoSchedule";
import { formatTimerDigits } from "../../utils/timerFormat";
import { CalendarAgenda } from "../nusa/CalendarAgenda";
import { Calendar } from "./Calendar";
import { RollDigit } from "./RollDigit";

// The notch's split view: month calendar on the left, timer/stopwatch (or the
// agenda for the selected day) on the right.
//
// Extracted from App.tsx with prop names identical to the values they replace,
// so the markup is untouched and the compiler flags anything left behind.
interface CalendarTimerPanelProps {
	isOpen: boolean;
	settingsCalendarEnabled: boolean;
	isCalendarMode: boolean;
	selectedCalendarDate: string | null;
	setSelectedCalendarDate: React.Dispatch<React.SetStateAction<string | null>>;
	datesWithTasks: Set<string>;
	setDatesWithTasks: (dates: Set<string>) => void;
	calendarViewDate: Date;
	setCalendarViewDate: (date: Date) => void;
	activeTimerTab: "timer" | "stopwatch";
	setActiveTimerTab: (tab: "timer" | "stopwatch") => void;
	isEditingTimer: boolean;
	timerEditDigits: string;
	setTimerEditDigits: (digits: string) => void;
	timerEditValid: boolean;
	timerInputRef: React.RefObject<HTMLInputElement | null>;
	minuteDigitItems: Array<{ digit: string; key: string }>;
	secondDigitItems: Array<{ digit: string; key: string }>;
	clockCompact: boolean;
	isTimerRunning: boolean;
	isTimerFinished: boolean;
	isStopwatchRunning: boolean;
	timerState: "idle" | "running" | "paused" | "finished";
	primaryTimerLabel: string;
	timerEndTime: string | null;
	timerSeconds: number;
	stopwatchSeconds: number;
	lastDurationSeconds: number;
	beginTimerEdit: () => void;
	commitTimerEdit: (start: boolean) => void;
	handlePrimaryTimerAction: () => void;
	resetTimer: () => void;
	resetStopwatch: () => void;
	startTimer: (seconds: number) => void;
	toggleStopwatch: () => void;
	formatStopwatchTime: (totalSec: number) => string;
}

export function CalendarTimerPanel({
	isOpen,
	settingsCalendarEnabled,
	isCalendarMode,
	selectedCalendarDate,
	setSelectedCalendarDate,
	datesWithTasks,
	setDatesWithTasks,
	calendarViewDate,
	setCalendarViewDate,
	activeTimerTab,
	setActiveTimerTab,
	isEditingTimer,
	timerEditDigits,
	setTimerEditDigits,
	timerEditValid,
	timerInputRef,
	minuteDigitItems,
	secondDigitItems,
	clockCompact,
	isTimerRunning,
	isTimerFinished,
	isStopwatchRunning,
	timerState,
	primaryTimerLabel,
	timerEndTime,
	timerSeconds,
	stopwatchSeconds,
	lastDurationSeconds,
	beginTimerEdit,
	commitTimerEdit,
	handlePrimaryTimerAction,
	resetTimer,
	resetStopwatch,
	startTimer,
	toggleStopwatch,
	formatStopwatchTime
}: CalendarTimerPanelProps) {
	return (
		<AnimatePresence initial={false}>
			{isOpen && settingsCalendarEnabled && isCalendarMode && (
				<motion.div
					key="calendar-view"
					className="calendar-timer-content split-view"
					onClick={(e) => e.stopPropagation()} /* Block mode switches when clicking inside */
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0, filter: "blur(4px)", transition: { duration: 0.1 } }}
					transition={{ type: "spring", stiffness: 400, damping: 30 }}
				>
					<div className="calendar-column">
						<Calendar
							selectedDate={selectedCalendarDate}
							onSelectDate={(dateStr) => {
								setSelectedCalendarDate((prev) => (prev === dateStr ? null : dateStr));
							}}
							datesWithTasks={datesWithTasks}
							currentViewDate={calendarViewDate}
							onMonthChange={setCalendarViewDate}
						/>
					</div>

					<div className="timer-column">
						{selectedCalendarDate !== null ? (
							<CalendarAgenda
								selectedDate={selectedCalendarDate}
								onBack={() => setSelectedCalendarDate(null)}
								onTasksChange={() => {
									setDatesWithTasks(getDatesWithTasks());
								}}
							/>
						) : (
							<>
								<div className="timer-tab-bar">
									<button
										type="button"
										className={`timer-tab-btn ${activeTimerTab === "timer" ? "active" : ""}`}
										onClick={() => setActiveTimerTab("timer")}
									>
										Timer
									</button>
									<button
										type="button"
										className={`timer-tab-btn ${activeTimerTab === "stopwatch" ? "active" : ""}`}
										onClick={() => setActiveTimerTab("stopwatch")}
									>
										Stopwatch
									</button>
								</div>

								{activeTimerTab === "timer" ? (
									<div className={`timer-section-new state-${timerState}`}>
										<div className="timer-main">
											<div className="timer-status">
												{isEditingTimer
													? "Set duration"
													: isTimerFinished
														? "Time's up"
														: timerEndTime
															? `${timerState === "paused" ? "Paused · " : ""}ends ${timerEndTime}`
															: "Click to edit"}
											</div>

											<div className={`timer-clock-row ${isEditingTimer ? "editing" : ""}`}>
												<div
													className={`timer-clock ${isEditingTimer && !timerEditValid ? "invalid" : ""}`}
													onClick={beginTimerEdit}
													title={isTimerRunning ? undefined : "Click to set a duration"}
												>
													{minuteDigitItems.map(({ digit, key }) => (
														<RollDigit key={key} value={digit} compact={clockCompact} />
													))}
													<span className="timer-colon">:</span>
													{secondDigitItems.map(({ digit, key }) => (
														<RollDigit key={key} value={digit} compact={clockCompact} />
													))}
												</div>
												<span className="timer-edit-underline" aria-hidden="true" />
												{isEditingTimer && (
													<input
														ref={timerInputRef}
														className="timer-edit-input"
														type="text"
														inputMode="numeric"
														aria-label="Set timer duration"
														value={formatTimerDigits(timerEditDigits)}
														onChange={(e) =>
															setTimerEditDigits(e.target.value.replace(/\D/g, "").slice(0, 5))
														}
														onKeyDown={(e) => {
															if (e.key === "Enter") commitTimerEdit(true);
														}}
														onBlur={() => commitTimerEdit(false)}
														onWheel={(e) => e.stopPropagation()}
													/>
												)}
											</div>
										</div>

										<div className="timer-controls-row">
											<span className="timer-controls-spacer" aria-hidden="true" />
											<button
												onClick={handlePrimaryTimerAction}
												onMouseDown={(e) => e.preventDefault()}
												className="timer-btn-play"
												title={primaryTimerLabel}
											>
												{isTimerRunning ? (
													<Pause size={14} strokeWidth={2} fill="currentColor" />
												) : (
													<Play size={14} strokeWidth={2} fill="currentColor" />
												)}
												<span>{primaryTimerLabel}</span>
											</button>
											<button
												onClick={resetTimer}
												className="timer-btn-reset"
												disabled={timerSeconds === 0 && !isTimerFinished}
												title="Reset"
											>
												<RotateCcw size={14} strokeWidth={2.5} />
											</button>
										</div>

										<div className="timer-preset-group">
											{[5, 15, 25, 50].map((mins) => (
												<button
													key={mins}
													onClick={() => startTimer(mins * 60)}
													className={`timer-preset-segment ${lastDurationSeconds === mins * 60 && !isTimerFinished ? "active" : ""}`}
												>
													{mins}m
												</button>
											))}
										</div>
									</div>
								) : (
									<div className="stopwatch-section">
										<div className="stopwatch-main">
											<div className="stopwatch-status">
												{isStopwatchRunning ? "Running" : stopwatchSeconds > 0 ? "Paused" : "Ready"}
											</div>
											<div className="stopwatch-clock">{formatStopwatchTime(stopwatchSeconds)}</div>
										</div>
										<div className="stopwatch-controls-row">
											<button
												type="button"
												onClick={toggleStopwatch}
												className="stopwatch-btn-play"
												title={isStopwatchRunning ? "Pause" : "Start"}
											>
												{isStopwatchRunning ? (
													<Pause size={14} strokeWidth={2} fill="currentColor" />
												) : (
													<Play size={14} strokeWidth={2} fill="currentColor" />
												)}
												<span>{isStopwatchRunning ? "Pause" : "Start"}</span>
											</button>
											<button
												type="button"
												onClick={resetStopwatch}
												className="stopwatch-btn-reset"
												disabled={stopwatchSeconds === 0 && !isStopwatchRunning}
												title="Reset"
											>
												<RotateCcw size={14} strokeWidth={2.5} />
											</button>
										</div>
									</div>
								)}
							</>
						)}
					</div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
