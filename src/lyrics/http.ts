import { invoke } from "@tauri-apps/api/core";

export interface HttpOptions {
	/** false → plain browser fetch (CORS-allow-listed providers only) */
	native?: boolean;
	timeoutMs?: number;
	headers?: Record<string, string>;
}

export interface LyricsHttp {
	text(url: string, options?: HttpOptions): Promise<string>;
	json<T = any>(url: string, options?: HttpOptions): Promise<T>;
}

const DEFAULT_TIMEOUT = 8000;

const withTimeout = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<T>((_, reject) => {
		timer = setTimeout(() => reject(new Error("timeout")), ms);
	});
	try {
		return await Promise.race([promise, timeout]);
	} finally {
		if (timer) clearTimeout(timer);
	}
};

/**
 * NetEase (music.163.com) sends no CORS headers, so its API is unreachable
 * from the webview. Those calls go through the Rust `lyrics_http_get` command,
 * which also lets us send the Referer the endpoint expects.
 */
const nativeText = (url: string, timeoutMs = DEFAULT_TIMEOUT): Promise<string> =>
	withTimeout(invoke<string>("lyrics_http_get", { url }), timeoutMs);

const browserText = async (
	url: string,
	{ timeoutMs = DEFAULT_TIMEOUT, headers }: HttpOptions = {}
): Promise<string> => {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const res = await fetch(url, {
			headers: {
				// LRCLIB asks clients to identify themselves.
				"LrcLib-Client": "YukiNotch/1.0.0 (https://github.com/Agiksopan)",
				...headers
			},
			signal: controller.signal
		});
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return await res.text();
	} finally {
		clearTimeout(timer);
	}
};

export const createHttp = (): LyricsHttp => ({
	async text(url, options = {}) {
		if (options.native) return nativeText(url, options.timeoutMs);
		try {
			return await browserText(url, options);
		} catch (error) {
			// A blocked/blocked-by-CORS origin still has the Rust path available.
			console.warn("browser fetch failed, retrying natively:", url, error);
			return nativeText(url, options.timeoutMs);
		}
	},
	async json<T = any>(url: string, options: HttpOptions = {}) {
		const raw = await this.text(url, options);
		try {
			return JSON.parse(raw) as T;
		} catch (error) {
			console.warn("Invalid JSON from", url, error);
			throw error;
		}
	}
});
