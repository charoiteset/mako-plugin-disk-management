// Measures folders for Disk management and starts its agent, because a plugin can't. It never deletes anything.
// macOS starts it when the panel leaves a request in the plugin's "in" folder. It answers in view.json, and exits.
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { picked } from "./models.mjs";

const run = promisify(execFile);
const HOME = os.homedir();
const DATA = path.join(HOME, "Library/Application Support/mako/plugin-data");
const FOLDER = path.join(DATA, "disk-management/files/global");
const exists = (file) => fs.access(file).then(() => true, () => false);
const json = async (file, otherwise) => JSON.parse(await fs.readFile(file, "utf8").catch(() => JSON.stringify(otherwise)));
const clip = (text, max) => text.replace(/\s+/g, " ").trim().slice(0, max);
const TOOL = path.join(DATA, "disk-management/bin/mako"); // Mako's own command, where install.sh puts it

const lib = (rest) => path.join(HOME, "Library", rest);
const at = (rest) => path.join(HOME, rest);
// rebuilt: tools make it again by themselves, so clearing it only costs time. clear: the tool's own command for it.
const PLACES = [
  { name: "Go build cache", paths: [lib("Caches/go-build")], rebuilt: true, clear: "go clean -cache", note: "Compiled pieces that speed up Go builds." },
  { name: "Go modules", paths: [at("go/pkg/mod")], rebuilt: true, clear: "go clean -modcache", note: "Downloaded Go libraries." },
  { name: "golangci-lint cache", paths: [lib("Caches/golangci-lint")], rebuilt: true, clear: "golangci-lint cache clean", note: "Saved results of Go code checks." },
  { name: "npm cache", paths: [at(".npm/_cacache"), at(".npm/_npx")], rebuilt: true, clear: "npm cache clean --force", note: "Downloaded npm packages, and tools run with npx." },
  { name: "pnpm store", paths: [lib("pnpm/store"), lib("Caches/pnpm")], rebuilt: true, clear: "pnpm store prune", note: "Downloaded pnpm packages." },
  { name: "Yarn cache", paths: [lib("Caches/Yarn"), at(".yarn/berry/cache")], rebuilt: true, clear: "yarn cache clean", note: "Downloaded Yarn packages." },
  { name: "Bun cache", paths: [lib("Caches/bun"), at(".bun/install/cache")], rebuilt: true, clear: "bun pm cache rm", note: "Downloaded Bun packages." },
  { name: "Deno cache", paths: [lib("Caches/deno")], rebuilt: true, note: "Downloaded Deno modules." },
  { name: "pip cache", paths: [lib("Caches/pip")], rebuilt: true, clear: "pip3 cache purge", note: "Downloaded Python packages." },
  { name: "uv cache", paths: [at(".cache/uv")], rebuilt: true, clear: "uv cache clean", note: "Downloaded Python packages." },
  { name: "Poetry cache", paths: [lib("Caches/pypoetry/cache"), lib("Caches/pypoetry/artifacts")], rebuilt: true, note: "Downloaded Python packages." },
  { name: "Rust packages", paths: [at(".cargo/registry"), at(".cargo/git")], rebuilt: true, note: "Downloaded Rust libraries." },
  { name: "Gradle cache", paths: [at(".gradle/caches")], rebuilt: true, note: "Downloaded and compiled pieces of Android and Java builds." },
  { name: "Composer cache", paths: [lib("Caches/composer")], rebuilt: true, clear: "composer clear-cache", note: "Downloaded PHP packages." },
  { name: "CocoaPods cache", paths: [lib("Caches/CocoaPods"), at(".cocoapods/repos")], rebuilt: true, clear: "pod cache clean --all", note: "Downloaded iOS libraries." },
  { name: "Swift packages", paths: [lib("Caches/org.swift.swiftpm")], rebuilt: true, note: "Downloaded Swift libraries." },
  { name: "Homebrew downloads", paths: [lib("Caches/Homebrew")], rebuilt: true, clear: "brew cleanup -s", note: "Installers Homebrew kept." },
  { name: "Xcode build files", paths: [lib("Developer/Xcode/DerivedData")], rebuilt: true, note: "Rebuilt the next time you build in Xcode." },
  { name: "Xcode device files", paths: [lib("Developer/Xcode/iOS DeviceSupport")], rebuilt: true, note: "Copied again when you connect that iPhone or iPad." },
  { name: "JetBrains caches", paths: [lib("Caches/JetBrains")], rebuilt: true, note: "Indexes of your projects, made again when you open them." },
  { name: "iOS simulators", paths: [lib("Developer/CoreSimulator")], rebuilt: false, clear: "xcrun simctl delete unavailable", note: "Simulated iPhones and the apps on them. The command removes only the ones your Xcode can't use anymore." },
  { name: "Xcode archives", paths: [lib("Developer/Xcode/Archives")], rebuilt: false, note: "Builds you archived for release." },
  { name: "Android emulators", paths: [at(".android/avd")], rebuilt: false, note: "Simulated Android phones and the apps on them." },
  { name: "Maven packages", paths: [at(".m2/repository")], rebuilt: false, note: "Downloaded Java libraries, and any you installed yourself." },
  { name: "Dart packages", paths: [at(".pub-cache")], rebuilt: false, note: "Downloaded Dart and Flutter packages, and tools you installed with them." },
  { name: "Conda packages", paths: [at("miniconda3/pkgs"), at("miniforge3/pkgs"), at("anaconda3/pkgs")], rebuilt: false, clear: "conda clean --all", note: "Downloaded packages. Some environments may still use them." },
  { name: "Rust toolchains", paths: [at(".rustup/toolchains")], rebuilt: false, note: "Installed versions of Rust. Remove only the ones you don't use." },
  { name: "Test browsers", paths: [lib("Caches/ms-playwright"), lib("Caches/Cypress"), at(".cache/puppeteer")], rebuilt: false, note: "Browsers for Playwright, Cypress and Puppeteer. They have to be installed again." },
  { name: "AI models", paths: [at(".cache/huggingface"), at(".ollama/models")], rebuilt: false, note: "Downloaded models. Large to download again." },
  { name: "Other tool caches", paths: [at(".cache/codex-runtimes"), at(".cache/chroma"), at(".cache/zig"), at(".cache/antigravity")], rebuilt: false, note: "Kept by Codex, Chroma, Zig and Antigravity." },
  { name: "Claude temporary files", paths: [`/private/tmp/claude-${process.getuid()}`], rebuilt: false, note: "Scratch files of chats, including open ones." },
];
async function size(folder) {
  // du reports what it could read even when it exits with an error for a file it couldn't.
  const out = await run("du", ["-skx", folder], { timeout: 180000 }).then((r) => r.stdout, (e) => e.stdout ?? "");
  return (parseInt(out, 10) || 0) * 1024;
}

async function diskSpace() {
  const disk = await fs.statfs("/System/Volumes/Data");
  const places = [];
  const queue = [...PLACES];
  const worker = async () => {
    for (let next; (next = queue.shift());) {
      const { paths } = next;
      let bytes = 0;
      for (const p of paths) if (await exists(p)) bytes += await size(p);
      if (bytes >= 200e6) places.push({ ...next, bytes });
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { home: HOME, direct: Boolean(TOOL) && await exists(TOOL), free: disk.bavail * disk.bsize, total: disk.blocks * disk.bsize, places: places.sort((a, b) => b.bytes - a.bytes) };
}

// Mako's window takes mako:// links, but ignores one to a chat it hasn't heard of yet, so this looks whether it worked.
async function showChat(id) {
  for (let tries = 0; tries < 4; tries++) {
    await new Promise((done) => setTimeout(done, 500));
    await run("open", ["-b", "dev.ironpark.mako", `mako://session/${id}`], { timeout: 10000 });
    await new Promise((done) => setTimeout(done, 500));
    const { clients } = JSON.parse((await run(TOOL, ["client", "list", "--json"], { timeout: 10000 })).stdout);
    if (clients.some((c) => c.active_session_id === id)) return;
  }
}

// Starts the agent for "Find and clean" or "Clean up", with its prompt sent. A plugin can't choose a model, or start one outside a project.
async function startCleaner() {
  const folder = path.join(DATA, "disk-management/files/global");
  const asked = (await fs.readdir(path.join(folder, "in")).catch(() => [])).filter((n) => /^start-.*\.json$/.test(n));
  if (!asked.length) return false;
  const started = { error: "" };
  try {
    const { name = "Find and clean", prompt } = await json(path.join(folder, "in", asked.at(-1)), {});
    for (const n of asked) await fs.rm(path.join(folder, "in", n)); // before starting, so no agent is ever started twice
    const { default_agent: usual } = await json(path.join(DATA, "../gui.json"), {});
    const chosen = picked(path.join(DATA, "disk-management/settings.json"), "model", null);
    const request = { agent: chosen?.agent ?? (usual || "claude"), model: chosen?.id ?? "", project: HOME, name, prompt, cols: 120, rows: 36 };
    const { id } = JSON.parse((await run(TOOL, ["api", "call", "open_session", JSON.stringify(request)], { timeout: 60000, maxBuffer: 16 << 20 })).stdout);
    await showChat(id).catch((e) => console.error(new Date().toISOString(), "show", e.stderr || e)); // it's in the sidebar anyway
  } catch (e) {
    console.error(new Date().toISOString(), "clean", e.stderr || e);
    started.error = clip(e.stderr || e.message, 240);
  }
  await fs.writeFile(path.join(folder, "started.json.new"), JSON.stringify({ ...started, at: Date.now() }));
  await fs.rename(path.join(folder, "started.json.new"), path.join(folder, "started.json"));
  await tell();
  return true;
}

const tell = async () => {}; // the panel looks by itself every 15 seconds
const VIEW = path.join(FOLDER, "view.json");
const requests = async () => (await fs.readdir(path.join(FOLDER, "in")).catch(() => [])).filter((n) => n.endsWith(".json") && !n.startsWith("start-"));
async function measure() {
  for (let asked; (asked = await requests()).length;) {
    for (const n of asked) await fs.rm(path.join(FOLDER, "in", n), { force: true });
    let view;
    try {
      view = { ...(await diskSpace()), error: "" };
    } catch (e) {
      console.error(new Date().toISOString(), e);
      view = { ...(await json(VIEW, {})), error: clip(e.message, 240) };
    }
    await fs.writeFile(`${VIEW}.new`, JSON.stringify({ ...view, at: Date.now() }));
    await fs.rename(`${VIEW}.new`, VIEW);
  }
}
let busy = true; // measuring can take minutes, and starting an agent doesn't wait for it
const measuring = measure().finally(() => { busy = false; });
while (await startCleaner() || busy) await new Promise((done) => setTimeout(done, 300));
await measuring;
