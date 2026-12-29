import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";

function convertSettingValue(value: any): any {
	if (value === "true") return true;
	if (value === "false") return false;
	if (typeof value === "string" && value.trim() !== "" && !isNaN(Number(value)))
		return Number(value);
	return value;
}

/**
 * Centralized settings sync hook. Listens to:
 * - `settings-changed` — emitted by save_setting (yuki keys, native values)
 * - `settings-external-changed` — emitted by file watcher for external edits (yuki keys, string values)
 *
 * Automatically normalizes any legacy "bloom-" prefix to "yuki-".
 * Values may pass through String() conversion in the frontend, producing
 * "true"/"false" strings — the hook auto-converts these to booleans.
 *
 * @param handlers - Map of yuki-prefixed (or bloom-prefixed) key → setter
 * @param deps - Optional additional dependency array
 */
export function useSettingsSync(
	handlers: Record<string, (value: any) => void>,
	deps?: React.DependencyList
) {
	const handlersRef = useRef(handlers);
	handlersRef.current = handlers;

	useEffect(() => {
		const applyChange = (key: string, value: any) => {
			const yukiKey = key.startsWith("bloom-") ? "yuki-" + key.slice(6) : key;
			const bloomKey = key.startsWith("yuki-") ? "bloom-" + key.slice(5) : key;

			if (yukiKey === "yuki-weather-lat" || yukiKey === "yuki-weather-lon") {
				localStorage.removeItem(yukiKey);
				localStorage.removeItem(bloomKey);
			} else if (value !== null && value !== undefined) {
				try {
					localStorage.setItem(yukiKey, String(value));
					if (yukiKey !== bloomKey) {
						localStorage.removeItem(bloomKey);
					}
				} catch (e) {
					console.warn("Failed to set localStorage key:", e);
				}
			} else {
				try {
					localStorage.removeItem(yukiKey);
					localStorage.removeItem(bloomKey);
				} catch (e) {
					console.warn("Failed to remove localStorage key:", e);
				}
			}

			const handler =
				handlersRef.current[yukiKey] || handlersRef.current[bloomKey] || handlersRef.current[key];
			if (handler && value !== null && value !== undefined) {
				handler(convertSettingValue(value));
			}
		};

		const unlistenSC = listen<{ key: string; value: any }>("settings-changed", (event) => {
			applyChange(event.payload.key, event.payload.value);
		});

		const unlistenSEC = listen<{ key: string; value: any }>(
			"settings-external-changed",
			(event) => {
				applyChange(event.payload.key, event.payload.value);
			}
		);

		return () => {
			unlistenSC.then((fn) => fn());
			unlistenSEC.then((fn) => fn());
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, deps ?? []);
}
