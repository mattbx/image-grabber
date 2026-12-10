// Renders the Chrome Web Store screenshots 1-3 into ../docs/store/.
// Extra arguments go to `remotion still` (e.g. --browser-executable=/path/to/chromium).
import { execFileSync } from "node:child_process";

const shots = { save: 1, viewer: 2, open: 3 };
for (const [id, n] of Object.entries(shots)) {
  execFileSync("npx", ["remotion", "still", `Store-${id}`, "--image-format=png", `../docs/store/screenshot-${n}.png`, ...process.argv.slice(2)], { stdio: "inherit" });
}
