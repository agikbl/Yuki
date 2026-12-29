// Timer digit helpers.
//
// Extracted from App.tsx: both the notch shell and the calendar/timer panel need
// to render the same inline-edited duration, and these are pure functions with
// no React dependency.

/** Pomodoro timer limit. */
export const MAX_TIMER_SECONDS = 180 * 60;

/**
 * Inline timer editing: digits fill from the right and the colon is inserted
 * automatically ("130" -> 1:30, "2500" -> 25:00, "45" -> 0:45).
 */
export const timerDigitsToSeconds = (digits: string): number | null => {
	if (!digits) return null;
	const secs = parseInt(digits.slice(-2) || "0", 10);
	const mins = parseInt(digits.slice(0, -2) || "0", 10);
	const total = mins * 60 + secs;
	return total > 0 && total <= MAX_TIMER_SECONDS ? total : null;
};

export const timerSecondsToDigits = (seconds: number): string => {
	const mins = Math.floor(seconds / 60);
	const secs = seconds % 60;
	return `${mins}${secs.toString().padStart(2, "0")}`.replace(/^0+(?=\d)/, "");
};

export const formatTimerDigits = (digits: string): string => {
	if (!digits) return "0:00";
	const secs = digits.slice(-2).padStart(2, "0");
	const mins = parseInt(digits.slice(0, -2) || "0", 10);
	return `${mins}:${secs}`;
};
