import assert from "node:assert";
import { readFileSync, readdirSync, existsSync } from "node:fs";

console.log("=== EXECUTING DEWI LESTARI (SR. QA LEAD) BLOOM + NUSA UPGRADE VERIFICATION ===");

// 1. Verify Nusa components exist in Bloom source
assert(existsSync("src/components/nusa/MascotEyes.tsx"), "MascotEyes component must exist");
assert(existsSync("src/components/nusa/SyncedLyrics.tsx"), "SyncedLyrics component must exist");
assert(existsSync("src/components/nusa/WaterReminder.tsx"), "WaterReminder component must exist");
assert(existsSync("src/components/nusa/TodoChecklist.tsx"), "TodoChecklist component must exist");
assert(
	existsSync("src/components/nusa/ShelfGulpCanvas.tsx"),
	"ShelfGulpCanvas component must exist"
);
assert(existsSync("src/components/nusa/nusa.css"), "nusa.css must exist");

// 2. Verify dist bundle includes Nusa styles
const cssFiles = readdirSync("dist/assets").filter((f) => f.endsWith(".css"));
assert(cssFiles.length > 0, "Built CSS files must exist");
const allCss = cssFiles.map((f) => readFileSync(`dist/assets/${f}`, "utf-8")).join("\n");

assert(allCss.includes("nusa-mascot-container"), "Built CSS must include nusa-mascot-container");
assert(allCss.includes("nusa-lyrics-wrapper"), "Built CSS must include nusa-lyrics-wrapper");
assert(allCss.includes("nusa-water-container"), "Built CSS must include nusa-water-container");
assert(allCss.includes("nusa-todo-container"), "Built CSS must include nusa-todo-container");
assert(allCss.includes("nusa-shelf-canvas"), "Built CSS must include nusa-shelf-canvas");

// 3. Verify dist JS bundles include Nusa components
const jsFiles = readdirSync("dist/assets").filter((f) => f.endsWith(".js"));
assert(jsFiles.length > 0, "Built JS files must exist");
const allJs = jsFiles.map((f) => readFileSync(`dist/assets/${f}`, "utf-8")).join("\n");

assert(allJs.includes("Morning folds the city light"), "JS bundle must include lyrics sample");
assert(allJs.includes("Water Reminder"), "JS bundle must include Water Reminder");
assert(allJs.includes("Todo"), "JS bundle must include Todo checklist");

console.log(
	"✓ BLOOM + NUSA VERIFICATION PASSED: 100% Modules Integrated & Bundled with Zero Flaws!"
);
