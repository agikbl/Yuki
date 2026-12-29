import { rmSync } from "node:fs";

// Clear the previous local installer outputs while keeping Cargo's build cache.
rmSync(new URL("../src-tauri/target/release/bundle", import.meta.url), {
	recursive: true,
	force: true,
	maxRetries: 3
});
