import { Coordinates, CalculationMethod, PrayerTimes, Madhab } from "adhan";
import * as SunCalc from "suncalc";
import { invoke } from "@tauri-apps/api/core";

// Register Indonesian custom sun angles
try {
	(SunCalc as any).addTime(-20, "fajrKemenag", "nightTwenty");
	(SunCalc as any).addTime(4.5, "dhuhaStart", "eveningLowSun");
} catch {
	// Ignore if already registered
}

export interface NextPrayerInfo {
	name: "Imsak" | "Subuh" | "Terbit" | "Dhuha" | "Zuhur" | "Ashar" | "Maghrib" | "Isya";
	time: Date;
	minutesRemaining: number;
	formattedTime: string;
	isPreReminderActive: boolean; // T - 10 min
}

export interface PrayerSchedule {
	imsak: string;
	fajr: string;
	sunrise: string;
	dhuha: string;
	dhuhr: string;
	asr: string;
	maghrib: string;
	isha: string;
	qiyam: string;
	solarNoon: string;
	// Raw Date objects
	dates: {
		imsak: Date;
		fajr: Date;
		sunrise: Date;
		dhuha: Date;
		dhuhr: Date;
		asr: Date;
		maghrib: Date;
		isha: Date;
		qiyam: Date;
		solarNoon: Date;
	};
	cityName: string;
	nextPrayer: NextPrayerInfo;
}

export type SkyPhaseId =
	| "qiyam"
	| "fajr"
	| "dhuha"
	| "zuhur"
	| "asr"
	| "maghrib"
	| "isya"
	| "subuh"
	| "syuruq_dhuha";

export interface SkyState {
	phase: SkyPhaseId;
	phaseName: string;
	phaseDescription: string;
	solarAltitude: number;
	altitudeDegrees: number;
	solarAzimuth: number;
	sunArcX: number;
	sunArcY: number;
	sunX: number;
	sunY: number;
	isDay: boolean;
	moonFraction: number;
	moonPhase: number;
	moonAltitude: number;
	moonAzimuth: number;
	moonArcX: number;
	moonArcY: number;
	moonX: number;
	moonY: number;
}

export interface PrayerConfig {
	enabled: boolean;
	calculationMethod: "kemenag" | "muhammadiyah";
	cityName: string;
	latitude: number;
	longitude: number;
	timezone?: string;
	autoPauseMedia: boolean;
	notificationModes: {
		fajr: "full" | "chime" | "silent";
		dhuhr: "full" | "chime" | "silent";
		asr: "full" | "chime" | "silent";
		maghrib: "full" | "chime" | "silent";
		isha: "full" | "chime" | "silent";
	};
	adjustments: {
		fajr: number;
		sunrise: number;
		dhuha: number;
		dhuhr: number;
		asr: number;
		maghrib: number;
		isha: number;
	};
	audioCustomPath?: string;
	audioCustomPathFajr?: string;
}

export function getPrayerConfigFromStorage(): PrayerConfig {
	const enabled = localStorage.getItem("yuki-prayer-enabled") !== "false";
	const method = (localStorage.getItem("yuki-prayer-calc-method") ||
		localStorage.getItem("yuki-prayer-method") ||
		"kemenag") as "kemenag" | "muhammadiyah";
	const cityName = localStorage.getItem("yuki-prayer-city") || "Makassar";
	const lat = parseFloat(localStorage.getItem("yuki-prayer-lat") || "-5.1477");
	const lng = parseFloat(
		localStorage.getItem("yuki-prayer-lon") || localStorage.getItem("yuki-prayer-lng") || "119.4327"
	);
	const autoPauseMedia = localStorage.getItem("yuki-prayer-autopause-media") !== "false";

	const notificationModes = {
		fajr: ((localStorage.getItem("yuki-prayer-mode-fajr") as any) || "full") as
			| "full"
			| "chime"
			| "silent",
		dhuhr: ((localStorage.getItem("yuki-prayer-mode-dhuhr") as any) || "full") as
			| "full"
			| "chime"
			| "silent",
		asr: ((localStorage.getItem("yuki-prayer-mode-asr") as any) || "full") as
			| "full"
			| "chime"
			| "silent",
		maghrib: ((localStorage.getItem("yuki-prayer-mode-maghrib") as any) || "full") as
			| "full"
			| "chime"
			| "silent",
		isha: ((localStorage.getItem("yuki-prayer-mode-isha") as any) || "full") as
			| "full"
			| "chime"
			| "silent"
	};

	const adjustments = {
		fajr: parseInt(
			localStorage.getItem("yuki-prayer-adj-fajr") ||
				localStorage.getItem("yuki-prayer-correction-fajr") ||
				"2",
			10
		),
		sunrise: parseInt(
			localStorage.getItem("yuki-prayer-adj-sunrise") ||
				localStorage.getItem("yuki-prayer-correction-sunrise") ||
				"-2",
			10
		),
		dhuha: parseInt(
			localStorage.getItem("yuki-prayer-adj-dhuha") ||
				localStorage.getItem("yuki-prayer-correction-dhuha") ||
				"2",
			10
		),
		dhuhr: parseInt(
			localStorage.getItem("yuki-prayer-adj-dhuhr") ||
				localStorage.getItem("yuki-prayer-correction-dhuhr") ||
				"2",
			10
		),
		asr: parseInt(
			localStorage.getItem("yuki-prayer-adj-asr") ||
				localStorage.getItem("yuki-prayer-correction-asr") ||
				"2",
			10
		),
		maghrib: parseInt(
			localStorage.getItem("yuki-prayer-adj-maghrib") ||
				localStorage.getItem("yuki-prayer-correction-maghrib") ||
				"2",
			10
		),
		isha: parseInt(
			localStorage.getItem("yuki-prayer-adj-isha") ||
				localStorage.getItem("yuki-prayer-correction-isha") ||
				"2",
			10
		)
	};

	const audioCustomPath = localStorage.getItem("yuki-prayer-custom-audio") || undefined;
	const audioCustomPathFajr = localStorage.getItem("yuki-prayer-custom-audio-fajr") || undefined;

	return {
		enabled,
		calculationMethod: method,
		cityName,
		latitude: isNaN(lat) ? -5.1477 : lat,
		longitude: isNaN(lng) ? 119.4327 : lng,
		autoPauseMedia,
		notificationModes,
		adjustments,
		audioCustomPath,
		audioCustomPathFajr
	};
}

export function savePrayerConfigToStorage(cfg: PrayerConfig) {
	localStorage.setItem("yuki-prayer-enabled", String(cfg.enabled));
	localStorage.setItem("yuki-prayer-calc-method", cfg.calculationMethod);
	localStorage.setItem("yuki-prayer-city", cfg.cityName);
	localStorage.setItem("yuki-prayer-lat", String(cfg.latitude));
	localStorage.setItem("yuki-prayer-lon", String(cfg.longitude));
	localStorage.setItem("yuki-prayer-autopause-media", String(cfg.autoPauseMedia));

	localStorage.setItem("yuki-prayer-mode-fajr", cfg.notificationModes.fajr);
	localStorage.setItem("yuki-prayer-mode-dhuhr", cfg.notificationModes.dhuhr);
	localStorage.setItem("yuki-prayer-mode-asr", cfg.notificationModes.asr);
	localStorage.setItem("yuki-prayer-mode-maghrib", cfg.notificationModes.maghrib);
	localStorage.setItem("yuki-prayer-mode-isha", cfg.notificationModes.isha);

	localStorage.setItem("yuki-prayer-adj-fajr", String(cfg.adjustments.fajr));
	localStorage.setItem("yuki-prayer-adj-sunrise", String(cfg.adjustments.sunrise));
	localStorage.setItem("yuki-prayer-adj-dhuha", String(cfg.adjustments.dhuha));
	localStorage.setItem("yuki-prayer-adj-dhuhr", String(cfg.adjustments.dhuhr));
	localStorage.setItem("yuki-prayer-adj-asr", String(cfg.adjustments.asr));
	localStorage.setItem("yuki-prayer-adj-maghrib", String(cfg.adjustments.maghrib));
	localStorage.setItem("yuki-prayer-adj-isha", String(cfg.adjustments.isha));

	if (cfg.audioCustomPath) {
		localStorage.setItem("yuki-prayer-custom-audio", cfg.audioCustomPath);
	} else {
		localStorage.removeItem("yuki-prayer-custom-audio");
	}

	invoke("save_setting", { key: "yuki-prayer-city", value: cfg.cityName }).catch(() => {});
	invoke("save_setting", { key: "yuki-prayer-lat", value: String(cfg.latitude) }).catch(() => {});
	invoke("save_setting", { key: "yuki-prayer-lon", value: String(cfg.longitude) }).catch(() => {});

	window.dispatchEvent(new CustomEvent("yuki-prayer-config-updated", { detail: cfg }));
}

function addMinutes(date: Date, minutes: number): Date {
	return new Date(date.getTime() + minutes * 60000);
}

function formatHM(d: Date): string {
	return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function calculatePrayerTimes(
	date: Date = new Date(),
	cfg: PrayerConfig = getPrayerConfigFromStorage()
): PrayerSchedule {
	const coords = new Coordinates(cfg.latitude, cfg.longitude);
	const params = CalculationMethod.Singapore();
	params.madhab = Madhab.Shafi;

	if (cfg.calculationMethod === "muhammadiyah") {
		params.fajrAngle = 18.0;
		params.ishaAngle = 18.0;
	} else {
		// Kemenag RI / MABIMS
		params.fajrAngle = 20.0;
		params.ishaAngle = 18.0;
	}

	const pt = new PrayerTimes(coords, date, params);

	const fajrDate = addMinutes(pt.fajr, cfg.adjustments?.fajr ?? 2);
	const sunriseDate = addMinutes(pt.sunrise, cfg.adjustments?.sunrise ?? -2);
	const dhuhrDate = addMinutes(pt.dhuhr, cfg.adjustments?.dhuhr ?? 2);
	const asrDate = addMinutes(pt.asr, cfg.adjustments?.asr ?? 2);
	const maghribDate = addMinutes(pt.maghrib, cfg.adjustments?.maghrib ?? 2);
	const ishaDate = addMinutes(pt.isha, cfg.adjustments?.isha ?? 2);
	const imsakDate = addMinutes(fajrDate, -10);

	const sunTimes = (SunCalc as any).getTimes(date, cfg.latitude, cfg.longitude);
	let dhuhaTime = (sunTimes as any)?.dhuhaStart || addMinutes(sunriseDate, 25);
	if (!dhuhaTime || isNaN(dhuhaTime.getTime())) {
		dhuhaTime = addMinutes(sunriseDate, 25);
	}
	const dhuhaDate = addMinutes(dhuhaTime, cfg.adjustments?.dhuha ?? 2);

	const tomorrow = new Date(date.getTime() + 24 * 3600 * 1000);
	const ptTomorrow = new PrayerTimes(coords, tomorrow, params);
	const fajrTomorrow = addMinutes(ptTomorrow.fajr, cfg.adjustments?.fajr ?? 2);
	const nightDuration = fajrTomorrow.getTime() - maghribDate.getTime();
	const qiyamDate = new Date(fajrTomorrow.getTime() - Math.floor(nightDuration / 3));
	const solarNoonDate = sunTimes?.solarNoon || dhuhrDate;

	const dates = {
		imsak: imsakDate,
		fajr: fajrDate,
		sunrise: sunriseDate,
		dhuha: dhuhaDate,
		dhuhr: dhuhrDate,
		asr: asrDate,
		maghrib: maghribDate,
		isha: ishaDate,
		qiyam: qiyamDate,
		solarNoon: solarNoonDate
	};

	const nextPrayer = getNextPrayerFromDates(dates, date);

	return {
		imsak: formatHM(imsakDate),
		fajr: formatHM(fajrDate),
		sunrise: formatHM(sunriseDate),
		dhuha: formatHM(dhuhaDate),
		dhuhr: formatHM(dhuhrDate),
		asr: formatHM(asrDate),
		maghrib: formatHM(maghribDate),
		isha: formatHM(ishaDate),
		qiyam: formatHM(qiyamDate),
		solarNoon: formatHM(solarNoonDate),
		dates,
		cityName: cfg.cityName,
		nextPrayer
	};
}

function getNextPrayerFromDates(
	dates: PrayerSchedule["dates"],
	now: Date = new Date()
): NextPrayerInfo {
	const items: Array<{
		name: NextPrayerInfo["name"];
		time: Date;
	}> = [
		{ name: "Imsak", time: dates.imsak },
		{ name: "Subuh", time: dates.fajr },
		{ name: "Terbit", time: dates.sunrise },
		{ name: "Dhuha", time: dates.dhuha },
		{ name: "Zuhur", time: dates.dhuhr },
		{ name: "Ashar", time: dates.asr },
		{ name: "Maghrib", time: dates.maghrib },
		{ name: "Isya", time: dates.isha }
	];

	for (const item of items) {
		const diffMs = item.time.getTime() - now.getTime();
		if (diffMs > 0) {
			const minutes = Math.floor(diffMs / 60000);
			return {
				name: item.name,
				time: item.time,
				minutesRemaining: minutes,
				formattedTime: formatHM(item.time),
				isPreReminderActive: minutes <= 10 && minutes >= 0
			};
		}
	}

	// Passed Isha, next is tomorrow Fajr/Imsak
	const tomorrowImsak = addMinutes(dates.imsak, 24 * 60);
	const diffMs = tomorrowImsak.getTime() - now.getTime();
	const minutes = Math.max(0, Math.floor(diffMs / 60000));

	return {
		name: "Imsak",
		time: tomorrowImsak,
		minutesRemaining: minutes,
		formattedTime: formatHM(tomorrowImsak),
		isPreReminderActive: false
	};
}

export function calculateSkyState(
	now: Date = new Date(),
	cfg: PrayerConfig = getPrayerConfigFromStorage()
): SkyState {
	const sunPos = (SunCalc as any).getPosition(now, cfg.latitude, cfg.longitude);
	const alt = (sunPos.altitude * 180) / Math.PI; // convert radians to degrees
	const az = (sunPos.azimuth * 180) / Math.PI;

	const moonIllum = (SunCalc as any).getMoonIllumination(now);
	const moonPos = (SunCalc as any).getMoonPosition(now, cfg.latitude, cfg.longitude);
	const moonAlt = (moonPos.altitude * 180) / Math.PI;
	const moonAz = (moonPos.azimuth * 180) / Math.PI;

	const sched = calculatePrayerTimes(now, cfg);
	const isPastNoon = now.getTime() > sched.dates.solarNoon.getTime();

	let phase: SkyPhaseId = "qiyam";
	let phaseDescription = "Sepertiga Malam Terakhir";
	let isDay = false;

	if (alt < -20) {
		phase = "qiyam";
		phaseDescription = "Sepertiga Malam / Qiyam";
		isDay = false;
	} else if (alt >= -20 && alt < -0.833) {
		phase = isPastNoon ? "isya" : "subuh";
		phaseDescription = isPastNoon ? "Isya & Senja" : "Fajar Shadiq & Subuh";
		isDay = false;
	} else if (alt >= -0.833 && alt < 6) {
		if (!isPastNoon) {
			phase = "syuruq_dhuha";
			phaseDescription = "Syuruq & Dhuha Awal";
			isDay = true;
		} else {
			phase = "maghrib";
			phaseDescription = "Maghrib & Ufuk Senja";
			isDay = false;
		}
	} else if (alt >= 6) {
		isDay = true;
		if (Math.abs(now.getTime() - sched.dates.solarNoon.getTime()) < 45 * 60 * 1000) {
			phase = "zuhur";
			phaseDescription = "Zuhur / Puncak Siang";
		} else if (!isPastNoon) {
			phase = "syuruq_dhuha";
			phaseDescription = "Dhuha Pagi";
		} else {
			phase = "asr";
			phaseDescription = "Ashar & Langit Keemasan";
		}
	}

	if (alt < -6 && alt >= -18 && isPastNoon) {
		phase = "isya";
		phaseDescription = "Isya Menjelang Malam";
	}

	let sunArcX = 0.5;
	let sunArcY = 0.5;
	const sunriseMs = sched.dates.sunrise.getTime();
	const sunsetMs = sched.dates.maghrib.getTime();
	const dayDuration = sunsetMs - sunriseMs;

	if (dayDuration > 0 && now.getTime() >= sunriseMs && now.getTime() <= sunsetMs) {
		sunArcX = 0.08 + 0.84 * ((now.getTime() - sunriseMs) / dayDuration);
		sunArcY = Math.max(0.1, 1 - 3.6 * Math.pow(sunArcX - 0.5, 2));
	} else {
		sunArcX = isPastNoon ? 0.95 : 0.05;
		sunArcY = 0.9;
	}

	const normMoonAlt = Math.max(0, Math.min(90, moonAlt)) / 90;
	const moonArcY = Math.max(0.1, 0.9 - normMoonAlt * 0.8);
	const moonArcX = Math.max(0.08, Math.min(0.92, (moonAz + 180) / 360));

	return {
		phase,
		phaseName: phaseDescription,
		phaseDescription,
		solarAltitude: alt,
		altitudeDegrees: alt,
		solarAzimuth: az,
		sunArcX,
		sunArcY,
		sunX: sunArcX,
		sunY: sunArcY,
		isDay,
		moonFraction: moonIllum.fraction,
		moonPhase: moonIllum.phase,
		moonAltitude: moonAlt,
		moonAzimuth: moonAz,
		moonArcX,
		moonArcY,
		moonX: moonArcX,
		moonY: moonArcY
	};
}

// Fallback Web Audio & HTML Audio
export const prayerAudio = {
	audioCtx: null as AudioContext | null,
	htmlAudio: null as HTMLAudioElement | null,
	activeAudioList: [] as HTMLAudioElement[],
	isStopped: false,
	stop() {
		try {
			this.isStopped = true;
			if (this.htmlAudio) {
				this.htmlAudio.pause();
				this.htmlAudio.currentTime = 0;
				this.htmlAudio.src = "";
				this.htmlAudio = null;
			}
			for (const a of this.activeAudioList) {
				try {
					a.pause();
					a.currentTime = 0;
					a.src = "";
				} catch {}
			}
			this.activeAudioList = [];
			if (this.audioCtx && this.audioCtx.state !== "closed") {
				this.audioCtx.close();
				this.audioCtx = null;
			}
		} catch {}
	},
	playAdhanFile(src?: string) {
		try {
			this.stop();
			this.isStopped = false;
			let target = src && src.trim() ? src.trim() : "/adzan.mp3";
			const audio = new Audio(target);
			audio.volume = 1.0;
			this.htmlAudio = audio;
			this.activeAudioList.push(audio);
			audio.play().catch((err) => {
				if (this.isStopped || (err && err.name === "AbortError")) {
					return;
				}
				console.warn("Primary audio play failed, falling back to bundled /adzan.mp3:", err);
				if (target !== "/adzan.mp3") {
					const audio2 = new Audio("/adzan.mp3");
					audio2.volume = 1.0;
					this.htmlAudio = audio2;
					this.activeAudioList.push(audio2);
					audio2.play().catch((err2) => {
						if (this.isStopped || (err2 && err2.name === "AbortError")) return;
						const audio3 = new Audio("/adhan.mp3");
						audio3.volume = 1.0;
						this.htmlAudio = audio3;
						this.activeAudioList.push(audio3);
						audio3.play().catch(() => {});
					});
				}
			});
		} catch {}
	},
	playSoftChime() {
		try {
			this.stop();
			this.isStopped = false;
			const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
			if (!AudioContextClass) return;
			const ctx = new AudioContextClass();
			this.audioCtx = ctx;

			const osc = ctx.createOscillator();
			const gain = ctx.createGain();

			osc.type = "sine";
			osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
			osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.3); // A5

			gain.gain.setValueAtTime(0.3, ctx.currentTime);
			gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

			osc.connect(gain);
			gain.connect(ctx.destination);

			osc.start();
			osc.stop(ctx.currentTime + 1.2);
		} catch {}
	}
};

// Singleton Background Worker
class PrayerServiceWorker {
	private timer: any = null;
	private throttled = false;
	private lastPreReminderPrayer: string | null = null;
	private lastEnteredPrayer: string | null = null;

	public init() {
		if (this.timer) return;
		this.startInterval(1000);
	}

	public setThrottled(throttled: boolean) {
		if (this.throttled === throttled) return;
		this.throttled = throttled;
		this.startInterval(throttled ? 2000 : 1000);
	}

	private startInterval(intervalMs: number) {
		if (this.timer) clearInterval(this.timer);
		this.timer = setInterval(() => {
			this.checkPrayerWorker();
		}, intervalMs);
	}

	private async checkPrayerWorker() {
		const cfg = getPrayerConfigFromStorage();
		if (!cfg.enabled) return;

		const now = new Date();
		const schedule = calculatePrayerTimes(now, cfg);

		const triggerList: Array<{
			id: string;
			name: string;
			time: Date;
			mode: "full" | "chime" | "silent";
			customAudio?: string;
		}> = [
			{
				id: "fajr",
				name: "Subuh",
				time: schedule.dates.fajr,
				mode: cfg.notificationModes.fajr,
				customAudio: cfg.audioCustomPathFajr || cfg.audioCustomPath
			},
			{
				id: "dhuhr",
				name: "Zuhur",
				time: schedule.dates.dhuhr,
				mode: cfg.notificationModes.dhuhr,
				customAudio: cfg.audioCustomPath
			},
			{
				id: "asr",
				name: "Ashar",
				time: schedule.dates.asr,
				mode: cfg.notificationModes.asr,
				customAudio: cfg.audioCustomPath
			},
			{
				id: "maghrib",
				name: "Maghrib",
				time: schedule.dates.maghrib,
				mode: cfg.notificationModes.maghrib,
				customAudio: cfg.audioCustomPath
			},
			{
				id: "isha",
				name: "Isya",
				time: schedule.dates.isha,
				mode: cfg.notificationModes.isha,
				customAudio: cfg.audioCustomPath
			}
		];

		const nowMs = now.getTime();
		const dateKey = now.toISOString().slice(0, 10);

		for (const p of triggerList) {
			const diff = p.time.getTime() - nowMs;
			const diffSeconds = Math.round(diff / 1000);
			const prayerTriggerKey = `${p.id}_${dateKey}`;

			// Pre-reminder (T - 10 minutes)
			if (diffSeconds > 585 && diffSeconds <= 600) {
				if (this.lastPreReminderPrayer !== prayerTriggerKey) {
					this.lastPreReminderPrayer = prayerTriggerKey;
					window.dispatchEvent(
						new CustomEvent("prayer-pre-reminder", {
							detail: {
								prayerName: p.name,
								prayerId: p.id,
								time: p.time,
								message: `10 menit menuju waktu ${p.name} — simpan pekerjaanmu`
							}
						})
					);
				}
			}

			// Masuk waktu (T = 0, toleransi hingga 45 detik agar tahan sleep / background drift)
			if (diffSeconds <= 15 && diffSeconds >= -45) {
				if (this.lastEnteredPrayer !== prayerTriggerKey) {
					this.lastEnteredPrayer = prayerTriggerKey;

					if (cfg.autoPauseMedia) {
						try {
							await invoke("explicit_pause_media");
						} catch {}
					}

					if (p.mode === "full") {
						// Play immediately via Web Audio (identik dengan test audio di pengaturan)
						prayerAudio.playAdhanFile(p.customAudio || "/adzan.mp3");
						try {
							await invoke("play_adhan", {
								prayerName: p.name,
								mode: p.mode,
								filePath: p.customAudio || null
							});
						} catch {}
					} else if (p.mode === "chime") {
						prayerAudio.playSoftChime();
						try {
							await invoke("play_adhan", {
								prayerName: p.name,
								mode: p.mode,
								filePath: p.customAudio || null
							});
						} catch {}
					}

					window.dispatchEvent(
						new CustomEvent("prayer-time-entered", {
							detail: {
								prayerName: p.name,
								prayerId: p.id,
								mode: p.mode,
								time: p.time
							}
						})
					);
				}
			}
		}
	}
}

export const prayerWorker = new PrayerServiceWorker();
