// Types shared between the notch shell (App.tsx) and the panels extracted from
// it. Kept in their own module so a panel never has to import App.tsx — that
// would recreate the circular import we removed for Visualizer.

export type NotchPanel =
	| "calendar"
	| "command-center"
	| "water"
	| "todo"
	| "shelf"
	| "converter"
	| "tracker"
	| "prayer";

export type YukiMode =
	| "music"
	| "calendar"
	| "command-center"
	| "announcement"
	| "status"
	| "shelf"
	| "converter"
	| "wifi"
	| "bluetooth"
	| "lyrics"
	| "water"
	| "todo"
	| "tracker"
	| "prayer"
	| "pet";

export interface WifiStatus {
	enabled: boolean;
	connected: boolean;
	ssid: string | null;
}

// Shared by the notch shell and the bubbles that hang off it.
export interface MediaInfo {
	title: string;
	artist: string;
	is_playing: boolean;
	has_media: boolean;
	artwork?: string[];
	position_ms?: number;
	duration_ms?: number;
	seek_enabled?: boolean;
	position_updated_at?: number;
}

export interface ShelfItem {
	id: string;
	type: "file" | "text";
	name: string;
	path?: string;
	text?: string;
	timestamp: number;
}
