// Last step of `npm run build`: prints /cv/en and /cv/es to dist/cv/*.pdf with Chrome or Edge
// (GitHub runners include Chrome).
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { preview } from "astro";

const run = promisify(execFile);
const { LOCALAPPDATA = "", PROGRAMFILES = "", CHROME_PATH } = process.env;
const browser = [
  CHROME_PATH,
  join(PROGRAMFILES, "Google/Chrome/Application/chrome.exe"),
  join(LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((path) => path && existsSync(path));
if (!browser) throw new Error("No Chrome or Edge found. Set CHROME_PATH to its executable.");

const outDir = resolve("dist/cv");
const server = await preview({ logLevel: "error", server: { port: 4390 } });

async function print(lang) {
  const profile = await mkdtemp(join(tmpdir(), "cv-pdf-"));
  const file = join(outDir, `unai-elorriaga-cv-${lang}.pdf`);
  await rm(file, { force: true });
  try {
    await run(
      browser,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        `--user-data-dir=${profile}`,
        "--virtual-time-budget=4000",
        "--no-pdf-header-footer",
        `--print-to-pdf=${file}`,
        `http://localhost:${server.port}/cv/${lang}/`,
      ],
      { timeout: 45_000 },
    );
    const pdf = await readFile(file, "latin1");
    const pages = pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
    console.log(`${file} (${Math.round(pdf.length / 1024)} KB, pages: ${pages})`);
    if (pages !== 1) {
      // Shown as an annotation in the GitHub Actions summary
      const prefix = process.env.GITHUB_ACTIONS ? "::warning::" : "";
      console.warn(`${prefix}The ${lang} CV has ${pages} pages: shorten src/data/profile.ts to fit one.`);
    }
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}

try {
  await Promise.all(["en", "es"].map(print));
} finally {
  await server.stop();
}
