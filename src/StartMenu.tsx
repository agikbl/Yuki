import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AnimatePresence, motion } from "framer-motion";
import {
	Search,
	Plus,
	Image as ImageIcon,
	Move,
	Check,
	RotateCcw,
	X,
	Play,
	Pause,
	SkipBack,
	SkipForward,
	Music,
	Lock,
	Moon,
	RotateCw,
	Power,
	Menu,
	StickyNote,
	Terminal
} from "lucide-react";
import { useSettingsSync } from "./hooks/useSettingsSync";
import { initTheme } from "./theme";

interface AppEntry {
	name: string;
	path: string;
	icon?: string | null;
}

interface MediaInfo {
	title: string;
	artist: string;
	is_playing: boolean;
	has_media: boolean;
	artwork?: string[];
	position_ms?: number;
	duration_ms?: number;
}

interface BannerPos {
	x: number;
	y: number;
	zoom: number;
}

const TOTAL_SLOTS = 18;
const DEFAULT_GREETING = "Hey There!!";
const DEFAULT_BANNER_POS: BannerPos = { x: 50, y: 50, zoom: 1 };
const LAST_LAUNCH_KEY = "yuki-startmenu-last-launch";

function readLastLaunch(): AppEntry | null {
	try {
		const entry = JSON.parse(localStorage.getItem(LAST_LAUNCH_KEY) || "null");
		return typeof entry?.name === "string" && typeof entry?.path === "string" ? entry : null;
	} catch {
		return null;
	}
}

function parseBannerPos(raw: unknown): BannerPos {
	if (!raw) return DEFAULT_BANNER_POS;
	try {
		const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
		const x = typeof (obj as any)?.x === "number" ? Math.min(100, Math.max(0, (obj as any).x)) : 50;
		const y = typeof (obj as any)?.y === "number" ? Math.min(100, Math.max(0, (obj as any).y)) : DEFAULT_BANNER_POS.y;
		const zoom =
			typeof (obj as any)?.zoom === "number" ? Math.min(2.4, Math.max(1, (obj as any).zoom)) : 1;
		return { x, y, zoom };
	} catch {
		return DEFAULT_BANNER_POS;
	}
}

function resolveAvatarIcon(startIcon: string): string {
	if (startIcon === "yuki-colorful" || startIcon === "bloom-colorful") return "/yuki-colorful.png";
	if (startIcon === "yuki-golden" || startIcon === "bloom-golden") return "/yuki-golden.png";
	if (startIcon === "yuki-biscuit" || startIcon === "bloom-biscuit") return "/yuki-biscuit.png";
	if (startIcon === "windows") return "/windows-11.png";
	if (startIcon.startsWith("custom:")) return startIcon.slice("custom:".length);
	return "/yuki.png";
}

function formatMs(ms?: number): string {
	if (!ms || ms <= 0 || !Number.isFinite(ms)) return "0:00";
	const totalSec = Math.floor(ms / 1000);
	const m = Math.floor(totalSec / 60);
	const s = totalSec % 60;
	return `${m}:${s.toString().padStart(2, "0")}`;
}

function createEmptySlots(): (AppEntry | null)[] {
	return Array.from({ length: TOTAL_SLOTS }, () => null);
}

function normalizeSlots(raw: unknown): (AppEntry | null)[] {
	const slots = createEmptySlots();
	if (!Array.isArray(raw)) return slots;
	for (let i = 0; i < Math.min(raw.length, TOTAL_SLOTS); i++) {
		const item = raw[i];
		if (
			item &&
			typeof item === "object" &&
			typeof (item as any).path === "string" &&
			typeof (item as any).name === "string"
		) {
			slots[i] = {
				name: (item as any).name,
				path: (item as any).path
			};
		}
	}
	return slots;
}

export default function StartMenu() {
	useEffect(() => initTheme(), []);
	const [query, setQuery] = useState("");
	const [launchError, setLaunchError] = useState<string | null>(null);
	const [launchFailedEntry, setLaunchFailedEntry] = useState<AppEntry | null>(null);
	const [lastLaunch, setLastLaunch] = useState(readLastLaunch);
	const [installedApps, setInstalledApps] = useState<AppEntry[]>([]);
	const [iconMap, setIconMap] = useState<Record<string, string>>({});
	const [slots, setSlots] = useState<(AppEntry | null)[]>(() => {
		try {
			const saved = localStorage.getItem("yuki-startmenu-apps");
			if (saved) return normalizeSlots(JSON.parse(saved));
		} catch {}
		return createEmptySlots();
	});

	const [bannerImg, setBannerImg] = useState<string>(
		() => localStorage.getItem("yuki-startmenu-banner") || ""
	);
	const [bannerPos, setBannerPos] = useState<BannerPos>(() =>
		parseBannerPos(localStorage.getItem("yuki-startmenu-banner-pos"))
	);
	const [isEditingBannerPos, setIsEditingBannerPos] = useState(false);

	const [note, setNote] = useState<string>(() => localStorage.getItem("yuki-startmenu-note") || "");
	const [noteSaved, setNoteSaved] = useState(true);
	const [greeting, setGreeting] = useState<string>(
		() => localStorage.getItem("yuki-startmenu-greeting") || DEFAULT_GREETING
	);
	const [startIcon, setStartIcon] = useState<string>(
		() => localStorage.getItem("yuki-start-icon") || "default"
	);

	const [media, setMedia] = useState<MediaInfo>({
		title: "",
		artist: "",
		is_playing: false,
		has_media: false
	});

	const [pickerSlotIdx, setPickerSlotIdx] = useState<number | null>(null);
	const [pickerQuery, setPickerQuery] = useState("");
	const [dragSourceIdx, setDragSourceIdx] = useState<number | null>(null);
	const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
	const [confirmPower, setConfirmPower] = useState<"restart" | "shutdown" | null>(null);

	const searchInputRef = useRef<HTMLInputElement>(null);
	const bannerInputRef = useRef<HTMLInputElement>(null);
	const bannerBoxRef = useRef<HTMLDivElement>(null);
	const bannerDragRef = useRef<{
		startX: number;
		startY: number;
		origX: number;
		origY: number;
	} | null>(null);
	const noteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const pendingIconsRef = useRef<Set<string>>(new Set());
	const suppressBlurRef = useRef(false);
	const launchingRef = useRef(false);
	const menuSessionRef = useRef(0);

	const closeMenu = useCallback(() => {
		menuSessionRef.current += 1;
		setLaunchError(null);
		setLaunchFailedEntry(null);
		setPickerSlotIdx(null);
		setConfirmPower(null);
		setIsEditingBannerPos(false);
		setQuery("");
		invoke("hide_yuki_start_menu").catch(() => {});
	}, []);

	const saveBannerPos = useCallback((next: BannerPos) => {
		setBannerPos(next);
		const serialized = JSON.stringify(next);
		localStorage.setItem("yuki-startmenu-banner-pos", serialized);
		invoke("save_setting", { key: "yuki-startmenu-banner-pos", value: serialized }).catch(() => {});
	}, []);

	// Sync settings in real time
	useSettingsSync({
		"yuki-startmenu-greeting": (val: string) => setGreeting(val || DEFAULT_GREETING),
		"yuki-start-icon": (val: string) => setStartIcon(val || "default"),
		"yuki-startmenu-banner": (val: string) => setBannerImg(val || ""),
		"yuki-startmenu-banner-pos": (val: string) => setBannerPos(parseBannerPos(val))
	});

	const refreshInstalledApps = useCallback(async () => {
		const apps = await invoke<AppEntry[]>("get_installed_apps").catch(() => []);
		if (apps.length > 0) {
			setInstalledApps(apps);
		}
		return apps;
	}, []);

	// Load initial settings, installed apps, and seed default slots once if empty
	useEffect(() => {
		let mounted = true;
		const loadInitial = async () => {
			try {
				const settings = await invoke<Record<string, unknown>>("load_settings").catch(
					() => ({}) as Record<string, unknown>
				);
				if (!mounted) return;
				if (
					typeof settings["yuki-startmenu-greeting"] === "string" &&
					settings["yuki-startmenu-greeting"].trim()
				) {
					setGreeting(settings["yuki-startmenu-greeting"]);
					localStorage.setItem("yuki-startmenu-greeting", settings["yuki-startmenu-greeting"]);
				}
				if (typeof settings["yuki-start-icon"] === "string") {
					setStartIcon(settings["yuki-start-icon"]);
				}
				if (typeof settings["yuki-startmenu-banner"] === "string") {
					setBannerImg(settings["yuki-startmenu-banner"]);
					localStorage.setItem("yuki-startmenu-banner", settings["yuki-startmenu-banner"]);
				}
				if (typeof settings["yuki-startmenu-banner-pos"] === "string") {
					const parsedPos = parseBannerPos(settings["yuki-startmenu-banner-pos"]);
					setBannerPos(parsedPos);
					localStorage.setItem("yuki-startmenu-banner-pos", JSON.stringify(parsedPos));
				}
				if (typeof settings["yuki-startmenu-note"] === "string") {
					setNote(settings["yuki-startmenu-note"]);
					localStorage.setItem("yuki-startmenu-note", settings["yuki-startmenu-note"]);
				}

				let hasSavedSlots = false;
				if (typeof settings["yuki-startmenu-apps"] === "string") {
					try {
						const parsed = normalizeSlots(JSON.parse(settings["yuki-startmenu-apps"]));
						setSlots(parsed);
						localStorage.setItem("yuki-startmenu-apps", JSON.stringify(parsed));
						hasSavedSlots = true;
					} catch {}
				} else if (localStorage.getItem("yuki-startmenu-apps")) {
					hasSavedSlots = true;
				}

				const apps = await refreshInstalledApps();
				if (!mounted) return;

				if (!hasSavedSlots) {
					const pinned = await invoke<AppEntry[]>("load_pinned_apps").catch(() => []);
					if (!mounted) return;
					const seedSource = pinned.length > 0 ? pinned : apps.slice(0, 8);
					const seeded = createEmptySlots();
					let idx = 0;
					for (const app of seedSource) {
						if (idx >= 12) break;
						if (app.path && app.path !== "start") {
							seeded[idx++] = { name: app.name, path: app.path };
						}
					}
					setSlots(seeded);
					const serialized = JSON.stringify(seeded);
					localStorage.setItem("yuki-startmenu-apps", serialized);
					invoke("save_setting", { key: "yuki-startmenu-apps", value: serialized }).catch(() => {});
				}
			} catch {}
		};
		loadInitial();
		return () => {
			mounted = false;
		};
	}, [refreshInstalledApps]);

	// Listen for open/close, installed apps, media updates, and window blur / Escape
	useEffect(() => {
		let disposed = false;
		let blurTimer: number | undefined;
		let blurVersion = 0;
		const cancelBlur = () => {
			window.clearTimeout(blurTimer);
			blurVersion += 1;
		};
		const unlisteners: (() => void)[] = [];
		const track = (p: Promise<() => void>) => {
			p.then((fn) => {
				if (disposed) fn();
				else unlisteners.push(fn);
			}).catch(() => {});
		};

		track(
			listen("startmenu-opened", () => {
				cancelBlur();
				menuSessionRef.current += 1;
				setLaunchError(null);
				setQuery("");
				setPickerSlotIdx(null);
				setConfirmPower(null);
				setIsEditingBannerPos(false);
				refreshInstalledApps();
				window.requestAnimationFrame(() => {
					searchInputRef.current?.focus();
				});
			})
		);

		track(
			listen("startmenu-closed", () => {
				cancelBlur();
				menuSessionRef.current += 1;
				setLaunchError(null);
				setQuery("");
				setPickerSlotIdx(null);
				setConfirmPower(null);
				setIsEditingBannerPos(false);
			})
		);

		track(
			listen("installed-apps-updated", () => {
				refreshInstalledApps();
			})
		);

		track(
			listen<MediaInfo>("media-update", (event) => {
				if (event.payload) {
					setMedia(event.payload);
				}
			})
		);

		const handleBlur = () => {
			cancelBlur();
			if (suppressBlurRef.current || launchingRef.current) return;
			const version = blurVersion;
			blurTimer = window.setTimeout(async () => {
				const focused = await getCurrentWindow()
					.isFocused()
					.catch(() => true);
				if (
					!focused &&
					version === blurVersion &&
					!suppressBlurRef.current &&
					!launchingRef.current
				) {
					closeMenu();
				}
			}, 160);
		};
		window.addEventListener("focus", cancelBlur);
		window.addEventListener("blur", handleBlur);
		return () => {
			disposed = true;
			cancelBlur();
			unlisteners.forEach((fn) => fn());
			window.removeEventListener("focus", cancelBlur);
			window.removeEventListener("blur", handleBlur);
		};
	}, [closeMenu, refreshInstalledApps]);

	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				if (isEditingBannerPos) {
					setIsEditingBannerPos(false);
				} else if (pickerSlotIdx !== null) {
					setPickerSlotIdx(null);
				} else if (launchError) {
					setLaunchError(null);
					setLaunchFailedEntry(null);
					searchInputRef.current?.focus();
				} else if (query) {
					setQuery("");
					searchInputRef.current?.focus();
				} else {
					closeMenu();
				}
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [closeMenu, isEditingBannerPos, launchError, pickerSlotIdx, query]);

	// Fetch icons lazily for pinned slots + search/picker visible items
	const ensureIcons = useCallback((apps: (AppEntry | null)[]) => {
		for (const app of apps) {
			if (!app?.path || pendingIconsRef.current.has(app.path)) continue;
			pendingIconsRef.current.add(app.path);
			invoke<string | null>("get_app_icon", { path: app.path, hwnd: null })
				.then((icon) => {
					if (icon) {
						setIconMap((prev) => ({ ...prev, [app.path]: icon }));
					}
				})
				.catch(() => {});
		}
	}, []);

	useEffect(() => {
		ensureIcons(slots);
	}, [slots, ensureIcons]);

	const persistSlots = useCallback((next: (AppEntry | null)[]) => {
		setSlots(next);
		const serialized = JSON.stringify(next);
		localStorage.setItem("yuki-startmenu-apps", serialized);
		invoke("save_setting", { key: "yuki-startmenu-apps", value: serialized }).catch(() => {});
	}, []);

	const launchApp = useCallback(
		async ({ name, path }: AppEntry) => {
			if (launchingRef.current) return;
			launchingRef.current = true;
			const session = menuSessionRef.current;
			setLaunchError(null);
			try {
				await invoke("open_app", { appName: path });
				const entry = { name, path };
				setLastLaunch(entry);
				try {
					localStorage.setItem(LAST_LAUNCH_KEY, JSON.stringify(entry));
				} catch (error) {
					console.warn("Could not save the last launch", error);
				}
				if (session === menuSessionRef.current) closeMenu();
			} catch (error) {
				console.error("Failed to launch app", error);
				if (session === menuSessionRef.current) {
					setLaunchError(`${name} tidak bisa dibuka. Coba lagi atau pilih aplikasi lain.`);
					setLaunchFailedEntry({ name, path });
				}
			} finally {
				launchingRef.current = false;
			}
		},
		[closeMenu]
	);

	// Quick system commands for Omni-Search
	const systemCommands = useMemo(
		() => [
			{
				id: "cmd-settings",
				name: "Yuki Settings",
				keywords: "settings pengaturan preferensi yuki",
				run: () => {
					closeMenu();
					invoke("open_settings_window").catch(() => {});
				}
			},
			{
				id: "cmd-lock",
				name: "Lock PC",
				keywords: "lock kunci layar",
				run: () => invoke("system_power_action", { action: "lock" }).catch(() => {})
			},
			{
				id: "cmd-sleep",
				name: "Sleep",
				keywords: "sleep tidur suspend",
				run: () => invoke("system_power_action", { action: "sleep" }).catch(() => {})
			},
			{
				id: "cmd-restart",
				name: "Restart PC",
				keywords: "restart reboot mulai ulang",
				run: () => invoke("system_power_action", { action: "restart" }).catch(() => {})
			},
			{
				id: "cmd-shutdown",
				name: "Shut Down",
				keywords: "shutdown matikan daya power off",
				run: () => invoke("system_power_action", { action: "shutdown" }).catch(() => {})
			}
		],
		[closeMenu]
	);

	const searchResults = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return { apps: [] as AppEntry[], cmds: [] as typeof systemCommands };
		const apps = installedApps
			.filter((a) => a.name.toLowerCase().includes(q) || a.path.toLowerCase().includes(q))
			.slice(0, 8);
		const cmds = systemCommands.filter(
			(c) => c.name.toLowerCase().includes(q) || c.keywords.includes(q)
		);
		return { apps, cmds };
	}, [query, installedApps, systemCommands]);

	useEffect(() => {
		if (searchResults.apps.length > 0) {
			ensureIcons(searchResults.apps);
		}
	}, [searchResults.apps, ensureIcons]);

	const pickerApps = useMemo(() => {
		const q = pickerQuery.trim().toLowerCase();
		const list = q ? installedApps.filter((a) => a.name.toLowerCase().includes(q)) : installedApps;
		return list.slice(0, 48);
	}, [pickerQuery, installedApps]);

	useEffect(() => {
		if (pickerSlotIdx !== null && pickerApps.length > 0) {
			ensureIcons(pickerApps);
		}
	}, [pickerSlotIdx, pickerApps, ensureIcons]);

	const handleSearchSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (searchResults.apps.length > 0) {
			void launchApp(searchResults.apps[0]);
		} else if (searchResults.cmds.length > 0) {
			searchResults.cmds[0].run();
		}
	};

	const handleBannerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
		suppressBlurRef.current = false;
		const file = e.target.files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => {
			const dataUrl = reader.result as string;
			const img = new window.Image();
			img.onload = () => {
				// Preserve full aspect ratio up to 1280px longest side so user can pan X/Y freely
				const maxDim = 1280;
				const longest = Math.max(img.width, img.height);
				const ratio = longest > maxDim ? maxDim / longest : 1;
				const canvas = document.createElement("canvas");
				canvas.width = Math.round(img.width * ratio);
				canvas.height = Math.round(img.height * ratio);
				const ctx = canvas.getContext("2d");
				if (ctx) {
					ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
					const compressed = canvas.toDataURL("image/jpeg", 0.88);
					setBannerImg(compressed);
					localStorage.setItem("yuki-startmenu-banner", compressed);
					invoke("save_setting", { key: "yuki-startmenu-banner", value: compressed }).catch(
						() => {}
					);
					saveBannerPos(DEFAULT_BANNER_POS);
					setIsEditingBannerPos(true);
				}
			};
			img.src = dataUrl;
		};
		reader.readAsDataURL(file);
		e.target.value = "";
	};

	const handleResetBanner = (e: React.MouseEvent) => {
		e.stopPropagation();
		setBannerImg("");
		setIsEditingBannerPos(false);
		localStorage.removeItem("yuki-startmenu-banner");
		invoke("save_setting", { key: "yuki-startmenu-banner", value: "" }).catch(() => {});
	};

	const handleBannerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
		if (!isEditingBannerPos || !bannerImg) return;
		if ((e.target as HTMLElement).closest(".sm-banner-pos-toolbar, .sm-banner-actions")) return;
		e.preventDefault();
		e.currentTarget.setPointerCapture(e.pointerId);
		bannerDragRef.current = {
			startX: e.clientX,
			startY: e.clientY,
			origX: bannerPos.x,
			origY: bannerPos.y
		};
	};

	const handleBannerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
		const drag = bannerDragRef.current;
		if (!drag || !bannerBoxRef.current) return;
		const rect = bannerBoxRef.current.getBoundingClientRect();
		const dx = e.clientX - drag.startX;
		const dy = e.clientY - drag.startY;
		// Dragging image down moves object-position Y toward 0% (top of photo); dragging up moves toward 100% (bottom)
		const sensitivityX = 100 / Math.max(120, rect.width * bannerPos.zoom);
		const sensitivityY = 100 / Math.max(80, rect.height * bannerPos.zoom);
		const nextX = Math.round(Math.min(100, Math.max(0, drag.origX - dx * sensitivityX)) * 10) / 10;
		const nextY = Math.round(Math.min(100, Math.max(0, drag.origY - dy * sensitivityY)) * 10) / 10;
		setBannerPos((prev) => ({ ...prev, x: nextX, y: nextY }));
	};

	const handleBannerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
		if (!bannerDragRef.current) return;
		try {
			e.currentTarget.releasePointerCapture(e.pointerId);
		} catch {}
		bannerDragRef.current = null;
		saveBannerPos(bannerPos);
	};

	const handleNoteChange = (val: string) => {
		setNote(val);
		setNoteSaved(false);
		localStorage.setItem("yuki-startmenu-note", val);
		if (noteTimerRef.current) clearTimeout(noteTimerRef.current);
		noteTimerRef.current = setTimeout(() => {
			invoke("save_setting", { key: "yuki-startmenu-note", value: val }).catch(() => {});
			setNoteSaved(true);
		}, 450);
	};

	const handlePowerClick = (action: "lock" | "sleep" | "restart" | "shutdown") => {
		if (action === "restart" || action === "shutdown") {
			if (confirmPower !== action) {
				setConfirmPower(action);
				if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
				confirmTimerRef.current = setTimeout(() => setConfirmPower(null), 3500);
				return;
			}
			setConfirmPower(null);
		}
		invoke("system_power_action", { action }).catch(() => {});
	};

	const handleSlotDrop = (targetIdx: number) => {
		if (dragSourceIdx === null || dragSourceIdx === targetIdx) {
			setDragSourceIdx(null);
			setDragOverIdx(null);
			return;
		}
		const next = [...slots];
		const temp = next[targetIdx];
		next[targetIdx] = next[dragSourceIdx];
		next[dragSourceIdx] = temp;
		persistSlots(next);
		setDragSourceIdx(null);
		setDragOverIdx(null);
	};

	const progressPct =
		media.duration_ms && media.duration_ms > 0 && media.position_ms !== undefined
			? Math.min(100, Math.max(0, (media.position_ms / media.duration_ms) * 100))
			: 0;
	const albumArt = media.artwork?.[0] || null;
	const hour = new Date().getHours();
	const auroraGreeting = hour < 5 || hour >= 18 ? "Selamat malam." : hour < 11 ? "Selamat pagi." : hour < 15 ? "Selamat siang." : "Selamat sore.";

	return (
		<div className="sm-viewport">
			<div className="sm-shell sm-aurora">
				<div className="sm-bento">
					{/* ZONA 1 — Search Bar (A4) */}
					<form
						className="sm-search-wrap"
						onSubmit={handleSearchSubmit}
						onClick={(event) => {
							if (event.target === event.currentTarget) searchInputRef.current?.focus();
						}}
					>
						<Search size={15} className="sm-search-icon" />
						<input
							ref={searchInputRef}
							type="text"
							className="sm-search-input"
							placeholder="Cari aplikasi atau perintah…"
							aria-label="Cari aplikasi atau perintah"
							value={query}
							onChange={(e) => setQuery(e.target.value)}
							autoFocus
						/>
						{query && (
							<button
								type="button"
								className="sm-search-clear"
								onClick={() => {
									setQuery("");
									searchInputRef.current?.focus();
								}}
								aria-label="Clear search"
							>
								<X size={13} />
							</button>
						)}
						{!query && <kbd className="sm-escape-hint">Esc</kbd>}

						{/* Live Omni-Search Dropdown */}
						<AnimatePresence>
							{query.trim().length > 0 && (
								<motion.div
									className="sm-search-results"
									initial={{ opacity: 0, y: -6 }}
									animate={{ opacity: 1, y: 0 }}
									exit={{ opacity: 0, y: -6 }}
									transition={{ duration: 0.12 }}
								>
									{searchResults.apps.length === 0 && searchResults.cmds.length === 0 ? (
										<div className="sm-search-empty">Tidak ditemukan hasil untuk "{query}"</div>
									) : (
										<>
											{searchResults.apps.map((app) => (
												<button
													key={app.path}
													type="button"
													className="sm-search-row"
													onClick={(event) => {
														event.stopPropagation();
														void launchApp(app);
													}}
												>
													<div className="sm-search-row-icon">
														{iconMap[app.path] ? (
															<img src={iconMap[app.path]} alt="" />
														) : (
															<span>{app.name[0]?.toUpperCase()}</span>
														)}
													</div>
													<span className="sm-search-row-name">{app.name}</span>
													<span className="sm-search-row-tag">App</span>
												</button>
											))}
											{searchResults.cmds.map((cmd) => (
												<button
													key={cmd.id}
													type="button"
													className="sm-search-row"
													onClick={(event) => {
														event.stopPropagation();
														cmd.run();
													}}
												>
													<div className="sm-search-row-icon cmd">
														<Terminal size={13} />
													</div>
													<span className="sm-search-row-name">{cmd.name}</span>
													<span className="sm-search-row-tag">Command</span>
												</button>
											))}
										</>
									)}
								</motion.div>
							)}
						</AnimatePresence>
					</form>

					<div className="sm-aurora-content">
					{/* ZONA 2 — Custom Photo Frame Banner (A3) */}
					<div
						ref={bannerBoxRef}
						className={`sm-banner${bannerImg ? " has-photo" : ""}${isEditingBannerPos ? " editing-pos" : ""}`}
						onPointerDown={handleBannerPointerDown}
						onPointerMove={handleBannerPointerMove}
						onPointerUp={handleBannerPointerUp}
						onPointerCancel={handleBannerPointerUp}
					>
						{bannerImg ? (
							<img
								src={bannerImg}
								alt="Custom banner"
								className="sm-banner-img"
								draggable={false}
								style={{
									objectPosition: `${bannerPos.x}% ${bannerPos.y}%`,
									transform: `scale(${bannerPos.zoom})`,
									transformOrigin: `${bannerPos.x}% ${bannerPos.y}%`
								}}
							/>
						) : (
							<div className="sm-banner-default" aria-hidden="true" />
						)}
						{!isEditingBannerPos && (
							<div className="sm-banner-caption">
								<span className="sm-banner-badge">✦ YUKI</span>
								<strong>{greeting === DEFAULT_GREETING ? auroraGreeting : greeting}</strong>
								<span className="sm-banner-sub">Aplikasi favorit siap dibuka.</span>
							</div>
						)}

						{!isEditingBannerPos && (
							<div className="sm-banner-actions">
								{bannerImg && (
									<button
										type="button"
										className="sm-banner-btn"
										title="Geser & atur posisi foto"
										onClick={(e) => {
											e.stopPropagation();
											setIsEditingBannerPos(true);
										}}
									>
										<Move size={12} />
										<span>Atur Posisi</span>
									</button>
								)}
								<button
									type="button"
									className="sm-banner-btn"
									title="Ganti gambar banner"
									onClick={(e) => {
										e.stopPropagation();
										suppressBlurRef.current = true;
										bannerInputRef.current?.click();
										window.setTimeout(() => {
											suppressBlurRef.current = false;
										}, 15000);
									}}
								>
									<ImageIcon size={12} />
									<span>{bannerImg ? "Ganti" : "Edit"}</span>
								</button>
								{bannerImg && (
									<button
										type="button"
										className="sm-banner-btn icon-only"
										title="Hapus foto banner"
										onClick={handleResetBanner}
									>
										<RotateCcw size={12} />
									</button>
								)}
							</div>
						)}

						{isEditingBannerPos && bannerImg && (
							<div className="sm-banner-pos-toolbar" onClick={(e) => e.stopPropagation()}>
								<span className="sm-banner-pos-hint">Drag foto untuk menggeser</span>
								<div className="sm-banner-pos-controls">
									<span className="sm-banner-zoom-label">Zoom</span>
									<input
										type="range"
										min="1"
										max="2.2"
										step="0.05"
										value={bannerPos.zoom}
										onChange={(e) => {
											const next = { ...bannerPos, zoom: parseFloat(e.target.value) };
											saveBannerPos(next);
										}}
										className="sm-banner-zoom-slider"
									/>
									<button
										type="button"
										className="sm-banner-btn"
										onClick={() => saveBannerPos(DEFAULT_BANNER_POS)}
									>
										Reset
									</button>
									<button
										type="button"
										className="sm-banner-btn done"
										onClick={() => setIsEditingBannerPos(false)}
									>
										<Check size={12} />
										<span>Selesai</span>
									</button>
								</div>
							</div>
						)}

						<input
							ref={bannerInputRef}
							type="file"
							accept="image/*"
							style={{ display: "none" }}
							onChange={handleBannerUpload}
						/>
					</div>

					<div className="sm-section-header">
						<h2>Aplikasi dispin</h2>
					</div>
					<div className="sm-grid">
						{slots.map((app, idx) => {
							const isDragOver = dragOverIdx === idx && dragSourceIdx !== idx;
							return (
								<div
									key={idx}
									className={`sm-slot ${app ? "filled" : "empty"} ${isDragOver ? "drag-over" : ""}`}
									draggable={!!app}
									onDragStart={() => setDragSourceIdx(idx)}
									onDragOver={(e) => {
										e.preventDefault();
										setDragOverIdx(idx);
									}}
									onDragLeave={() => {
										if (dragOverIdx === idx) setDragOverIdx(null);
									}}
									onDrop={(e) => {
										e.preventDefault();
										handleSlotDrop(idx);
									}}
									onDragEnd={() => {
										setDragSourceIdx(null);
										setDragOverIdx(null);
									}}
									onContextMenu={(e) => {
										e.preventDefault();
										if (app) {
											const next = [...slots];
											next[idx] = null;
											persistSlots(next);
										} else {
											setPickerQuery("");
											setPickerSlotIdx(idx);
										}
									}}
								>
									<button
										type="button"
										className="sm-slot-open"
										title={app?.name || "Tambah aplikasi"}
										onClick={() => {
											if (app) {
												void launchApp(app);
											} else {
												setPickerQuery("");
												setPickerSlotIdx(idx);
											}
										}}
									>
									{app ? (
										<>
											<div className="sm-slot-icon">
												{iconMap[app.path] ? (
													<img src={iconMap[app.path]} alt="" draggable={false} />
												) : (
													<span className="sm-slot-fallback">{app.name[0]?.toUpperCase()}</span>
												)}
											</div>
											<span className="sm-slot-name">{app.name}</span>
										</>
									) : (
										<><Plus size={16} className="sm-slot-plus" /><span className="sm-slot-name">Tambah</span></>
									)}
									</button>
									{app && (
											<button
												type="button"
												className="sm-slot-unpin"
												title="Lepas pin"
												aria-label={`Lepas pin ${app.name}`}
												onClick={(e) => {
													e.stopPropagation();
													const next = [...slots];
													next[idx] = null;
													persistSlots(next);
												}}
											>
												<X size={10} />
											</button>
									)}
								</div>
							);
						})}
					</div>

					<section className="sm-continue" aria-labelledby="sm-continue-title">
						<div className="sm-section-header"><h2 id="sm-continue-title">Lanjutkan</h2></div>
						{lastLaunch ? (
							<button type="button" className="sm-recent" onClick={() => void launchApp(lastLaunch)}>
								<span className="sm-recent-icon" aria-hidden="true">▤</span>
								<span className="sm-slot-name">{lastLaunch.name}</span>
								<span aria-hidden="true">↗</span>
							</button>
						) : <p className="sm-recent">Belum ada aplikasi yang dibuka lewat YUKI.</p>}
					</section>
					<section className="sm-extra" aria-labelledby="sm-extra-title">
						<div className="sm-section-header"><h2 id="sm-extra-title">Media &amp; catatan</h2></div>
					<div className="sm-widgets">
						{/* A1: Media Player / Now Playing */}
						<div className="sm-widget-card sm-media">
							{albumArt && (
								<div className="sm-media-glow" style={{ backgroundImage: `url(${albumArt})` }} />
							)}
							<div className="sm-media-top">
								<div className="sm-media-art">
									{albumArt ? (
										<img src={albumArt} alt="Album art" draggable={false} />
									) : (
										<Music size={22} className="sm-media-art-placeholder" />
									)}
								</div>
								<div className="sm-media-meta">
									<div className="sm-media-title">
										{media.has_media && media.title ? media.title : "Tidak ada media"}
									</div>
									<div className="sm-media-artist">
										{media.has_media && media.artist ? media.artist : "Putar musik di Windows"}
									</div>
									<div className="sm-media-controls">
										<button
											type="button"
											className="sm-media-btn"
											title="Previous"
											onClick={() => invoke("media_previous").catch(() => {})}
										>
											<SkipBack size={13} />
										</button>
										<button
											type="button"
											className="sm-media-btn primary"
											title={media.is_playing ? "Pause" : "Play"}
											onClick={() => invoke("media_play_pause").catch(() => {})}
										>
											{media.is_playing ? <Pause size={14} /> : <Play size={14} />}
										</button>
										<button
											type="button"
											className="sm-media-btn"
											title="Next"
											onClick={() => invoke("media_next").catch(() => {})}
										>
											<SkipForward size={13} />
										</button>
									</div>
								</div>
							</div>
							<div className="sm-media-progress-row">
								<span className="sm-media-time">{formatMs(media.position_ms)}</span>
								<div className="sm-media-bar">
									<div className="sm-media-bar-fill" style={{ width: `${progressPct}%` }} />
								</div>
								<span className="sm-media-time">{formatMs(media.duration_ms)}</span>
							</div>
						</div>

						{/* A2: Quick Note */}
						<div className="sm-widget-card sm-note">
							<div className="sm-note-header">
								<span className="sm-note-label">
									<StickyNote size={11} />
									Quick Note
								</span>
								<span
									className={`sm-note-dot ${noteSaved ? "saved" : "saving"}`}
									title={noteSaved ? "Tersimpan otomatis" : "Menyimpan..."}
								/>
							</div>
							<textarea
								className="sm-note-area"
								placeholder="Tulis catatan cepat..."
								value={note}
								onChange={(e) => handleNoteChange(e.target.value)}
							/>
						</div>
					</div>
					</section>
					</div>
				</div>

				{/* ZONA 5 — Footer Bar (User Profile & Power Actions) */}
				{launchError && (
					<div className="sm-launch-error" role="alert">
						<span>{launchError}</span>
						{launchFailedEntry && (
							<button type="button" onClick={() => void launchApp(launchFailedEntry)}>
								Coba lagi
							</button>
						)}
					</div>
				)}
				<div className="sm-footer">
					<div className="sm-profile">
						<div className="sm-avatar">
							<img src={resolveAvatarIcon(startIcon)} alt="Yuki" draggable={false} />
						</div>
						<span className="sm-greeting">YUKI</span>
					</div>

					<div className="sm-power-group">
						{confirmPower && (
							<span className="sm-power-confirm">
								Klik lagi untuk {confirmPower === "restart" ? "Restart" : "Shut Down"}
							</span>
						)}
						<button
							type="button"
							className="sm-power-btn"
							title="Lock"
							onClick={() => handlePowerClick("lock")}
						>
							<Lock size={14} />
						</button>
						<button
							type="button"
							className="sm-power-btn"
							title="Sleep"
							onClick={() => handlePowerClick("sleep")}
						>
							<Moon size={14} />
						</button>
						<button
							type="button"
							className={`sm-power-btn ${confirmPower === "restart" ? "danger-armed" : ""}`}
							title="Restart"
							onClick={() => handlePowerClick("restart")}
						>
							<RotateCw size={14} />
						</button>
						<button
							type="button"
							className={`sm-power-btn ${confirmPower === "shutdown" ? "danger-armed" : ""}`}
							title="Shut Down"
							onClick={() => handlePowerClick("shutdown")}
						>
							<Power size={14} />
						</button>
						<button
							type="button"
							className="sm-power-btn"
							title="Yuki Settings"
							onClick={() => {
								closeMenu();
								invoke("open_settings_window").catch(() => {});
							}}
						>
							<Menu size={14} />
						</button>
					</div>
				</div>

				{/* Inline App Picker Modal for '+' slots */}
				<AnimatePresence>
					{pickerSlotIdx !== null && (
						<motion.div
							className="sm-picker-backdrop"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
							onClick={() => setPickerSlotIdx(null)}
						>
							<motion.div
								className="sm-picker-card"
								initial={{ opacity: 0, scale: 0.95 }}
								animate={{ opacity: 1, scale: 1 }}
								exit={{ opacity: 0, scale: 0.95 }}
								transition={{ duration: 0.14 }}
								onClick={(e) => e.stopPropagation()}
							>
								<div className="sm-picker-header">
									<span>Pilih Aplikasi untuk Slot #{pickerSlotIdx + 1}</span>
									<button
										type="button"
										className="sm-picker-close"
										onClick={() => setPickerSlotIdx(null)}
									>
										<X size={14} />
									</button>
								</div>
								<div className="sm-picker-search">
									<Search size={13} />
									<input
										type="text"
										placeholder="Filter aplikasi..."
										value={pickerQuery}
										onChange={(e) => setPickerQuery(e.target.value)}
										autoFocus
									/>
								</div>
								<div className="sm-picker-list">
									{pickerApps.map((app) => (
										<button
											key={app.path}
											type="button"
											className="sm-picker-item"
											onClick={() => {
												const next = [...slots];
												next[pickerSlotIdx] = { name: app.name, path: app.path };
												persistSlots(next);
												setPickerSlotIdx(null);
											}}
										>
											<div className="sm-picker-item-icon">
												{iconMap[app.path] ? (
													<img src={iconMap[app.path]} alt="" />
												) : (
													<span>{app.name[0]?.toUpperCase()}</span>
												)}
											</div>
											<span className="sm-picker-item-name">{app.name}</span>
										</button>
									))}
								</div>
							</motion.div>
						</motion.div>
					)}
				</AnimatePresence>
			</div>
		</div>
	);
}
