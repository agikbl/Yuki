import type { LyricLine } from "./types";
import { looksLikeCreditLine } from "./text";

const TIMESTAMP = /\[(\d{1,3}):(\d{2}(?:[.:]\d{1,3})?)\]/g;

/** Cheap check so plain-text providers are not parsed as LRC by accident. */
export const hasTimestamps = (raw: string): boolean => {
	const re = new RegExp(TIMESTAMP.source);
	return re.test(raw);
};

const readGlobalOffset = (raw: string): number => {
	const match = raw.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
	if (!match) return 0;
	const ms = parseInt(match[1], 10);
	return Number.isFinite(ms) ? ms / 1000 : 0;
};

/**
 * Parses LRC. Handles repeated stamps on one line (`[00:12][01:04]hook`),
 * `[offset:]`, and drops the credit block NetEase/Megalobiz prepend
 * ("作词 : Ayase", "[by:K8SAY]") which is not sung.
 */
export const parseLrc = (raw: string): LyricLine[] => {
	if (!raw) return [];
	const lines = raw.split(/\r?\n/);
	const globalOffset = readGlobalOffset(raw);
	const parsed: LyricLine[] = [];
	let id = 0;

	for (const rawLine of lines) {
		const stamps = [...rawLine.matchAll(new RegExp(TIMESTAMP.source, "g"))];
		if (stamps.length === 0) continue;
		const text = rawLine.replace(/^(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/, "").trim();
		if (!text) continue;
		if (looksLikeCreditLine(text)) continue;
		// "[00:00.000] 作词 : Ayase" also arrives with a leading space
		if (/^\[[a-z]+:/i.test(text)) continue;

		for (const stamp of stamps) {
			const mins = parseInt(stamp[1], 10);
			const secs = parseFloat(String(stamp[2]).replace(":", "."));
			if (!Number.isFinite(mins) || !Number.isFinite(secs)) continue;
			parsed.push({
				id: id++,
				time: Math.max(0, mins * 60 + secs + globalOffset),
				text
			});
		}
	}

	parsed.sort((a, b) => a.time - b.time);
	return parsed;
};

/** Turns untimed lyrics into lines spread over the track (last-resort path). */
export const distributePlainLyrics = (plain: string, duration: number): LyricLine[] => {
	const lines = plain
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => {
			if (!line) return false;
			if (looksLikeCreditLine(line)) return false;
			if (/^\[[^\]]*\]$|^\([^)]*\)$/.test(line)) return false; // [Verse 1]
			if (/^\**\s*(romanized|romaji|translation|lyrics)\s*:?\s*\**$/i.test(line)) return false;
			return true;
		});

	if (lines.length === 0) return [];

	const total = duration > 0 ? duration : 180;
	const intro = Math.min(15, Math.max(6, total * 0.08));
	const outro = Math.min(12, total * 0.06);
	const usable = Math.max(10, total - intro - outro);
	const step = usable / Math.max(1, lines.length);

	return lines.map((text, index) => ({
		id: index,
		time: Math.round((intro + index * step) * 100) / 100,
		text
	}));
};
