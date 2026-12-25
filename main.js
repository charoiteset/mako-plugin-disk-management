// Disk management: how much is free, and which known folders take the most. It only looks: it never deletes anything.
import { chooseModel } from "./models.js";
import { isReady, setUp, setup } from "./setup.js";
import { again, ago, ask, follow, lasting, loading, newSession, pace, page, readJson, trouble } from "./panel.js";

const LOW = 25e9;
const FEW = 6; // places listed before "Show more"
const size = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB` : `${Math.round(bytes / 1e6)} MB`);

const advice = (p) => [
  p.rebuilt ? "It should be safe to clear, because tools make it again. Check that nothing is using it right now." : "Look at what's in it and tell me what I still need.",
  p.clear && `The tool's own command is \`${p.clear}\`. Use it rather than deleting files by hand, if the tool is installed.`,
].filter(Boolean).join(" ");
const paths = (p) => p.paths.map((path) => `- ${path}`).join("\n");
const sum = (places) => size(places.reduce((all, p) => all + p.bytes, 0));

// Starts an agent with the prompt sent. Without Mako's command the helper can't, so the New session window opens with the prompt in it.
async function start(state, ctx, name, prompt) {
  if (!state.view.direct) return newSession(ctx, state.view.home, prompt);
  if (state.finding) return;
  Object.assign(state, { finding: Date.now(), started: null });
  ctx.toast("Starting an agent");
  await ctx.datafs.write(`in/start-${state.finding}.json`, JSON.stringify({ name, prompt }), { makeDirs: true });
}

// Has an agent clean up one place or several.
function cleanUp(state, ctx, names) {
  const places = state.view.places.filter((p) => names.includes(p.name)), [first] = places;
  return start(state, ctx, `Clean up ${places.length === 1 ? first.name : `${places.length} places`}`, [
    ...(places.length === 1
      ? [`Help me free up disk space. "${first.name}" takes ${size(first.bytes)}:\n${paths(first)}`, first.note, advice(first)]
      : [`Help me free up disk space. These ${places.length} take ${sum(places)} together.`, ...places.map((p) => `"${p.name}", ${size(p.bytes)}:\n${paths(p)}\n${p.note} ${advice(p)}`)]),
    "Tell me exactly what you'd delete and how much space it frees, then wait for my OK before you delete anything.",
  ].join("\n\n"));
}

// Has an agent search the Mac itself, so it also finds what the helper doesn't know, and clean what you agree to.
const findPrompt = ({ free, places }) => [
  `Find what developer tools left behind on this Mac, and clean it up for me. ${size(free)} is free now.`,
  places.length && `Already measured:\n${places.map((p) => `- ${p.name}, ${size(p.bytes)}: ${p.paths.join(", ")}${p.rebuilt ? "" : " (look first)"}${p.clear ? `. Its own command: \`${p.clear}\`` : ""}`).join("\n")}`,
  "Search for more: caches of tools not listed here, Docker images and build cache, old versions of languages and tools, and node_modules, virtual environments and build folders in projects I haven't touched for months. Only read while you search.",
  "Leave my documents, photos, source code, uncommitted work, databases, passwords, settings and chats alone. If you aren't sure what something is, say so and leave it.",
  "Then show me one list, biggest first: what it is, its size, and whether tools make it again or it's gone for good. Wait for my OK before you delete anything.",
  "After my OK, clean up only what I agreed to. Use each tool's own command where it has one, and check that nothing is using the files. At the end, tell me how much space it freed.",
].filter(Boolean).join("\n\n");

const SLOW_MS = 90000; // no answer by then means the helper isn't there

async function load(state, ctx) {
  if (!(state.ready = await isReady(ctx))) return;
  await follow(state, ctx, 60 * 60000); // measuring reads a lot of files, so once an hour
  if (!state.finding) return;
  const started = await readJson(ctx, "started.json", null);
  if (started?.at >= state.finding) Object.assign(state, { started, finding: 0 });
  else if (Date.now() - state.finding > SLOW_MS) Object.assign(state, { finding: 0, silent: true });
}

function finding(ui, { finding, started }) {
  if (finding) return [ui.text("Starting an agent", { size: "small", tone: "muted" })];
  if (!started) return [];
  if (started.error) return [ui.text(`No agent was started: ${started.error}`, { size: "small", tone: "danger" })];
  return [ui.text(`An agent started ${ago(started.at)}. Its chat is in the sidebar, and it asks before it deletes anything.`, { size: "small", tone: "muted" })];
}

export default {
  activate(mako) {
    chooseModel(mako, { id: "disk-management", title: "Disk management", icon: "hard-drive", jobs: [{"key": "model", "label": "Model", "about": "For Find and clean, and Clean up. Auto uses the agent and model Mako starts with."}] });
    mako.commands.register("update", () => mako.blocks.reload("places"));

    mako.blocks.register("places", lasting({
      state: { view: null, shown: "all", open: "", more: false, picked: [], askedAt: 0, silent: false, finding: 0, started: null },
      refresh: (state) => (!state.ready || state.finding ? 15 : pace(state)),
      load,
      render(state, ui) {
        if (!state.ready) return setup(ui, "Disk management", "hard-drive");
        if (!state.view && !state.silent) return loading(ui);
        const { free = 0, total = 0, places: all = [], at = 0 } = state.view ?? {};
        const groups = { all, rebuilt: all.filter((p) => p.rebuilt), look: all.filter((p) => !p.rebuilt) };
        const places = groups[state.shown];
        const picked = places.filter((p) => state.picked.includes(p.name));
        const listed = places.filter((p, i) => state.more || i < FEW || picked.includes(p)); // what's selected is never out of sight
        const hidden = places.length - listed.length;
        const low = free < LOW;
        const used = total ? 1 - free / total : 0;

        const storage = ui.card([
          ui.row([
            ui.icon("hard-drive", { tone: "muted" }),
            ui.text("Storage", { variant: "heading", grow: 1 }),
            ui.pill(low ? "Almost full" : "Workable", { variant: "soft", tone: low ? "danger" : "success" }),
          ], { gap: 8 }),
          ui.row([ui.text(`${size(free)} free`, { variant: "heading", size: "large" }), ui.text(`of ${size(total)}`, { tone: "muted" })], { gap: 6 }),
          ui.progress(used),
          ui.text(`${Math.round(used * 100)}% used · checked ${ago(at)}`, { size: "small", tone: "muted" }),
          ui.wrap([ui.button("Find and clean", { key: "find", variant: "primary", disabled: state.finding > 0, tooltip: "It searches your Mac, shows you what it found, and cleans what you agree to", onTap: ["find"] })], { gap: 8 }),
          ...finding(ui, state),
        ], { key: "storage", tone: low ? "danger" : "" });

        // One place: its name and size over a bar as long as it is big, next to the biggest. The open one has the buttons.
        const place = (p, i) => {
          const open = p.name === state.open;
          return ui.column([
            ui.column([
              ui.row([
                ui.checkbox(picked.includes(p), "", { key: `pick-${i}`, onChange: ["pick", p.name] }),
                ui.text(p.name, { variant: "heading", grow: 1 }),
                ui.text(size(p.bytes), { tone: "muted" }),
                ui.icon(open ? "chevron-up" : "chevron-down", { size: "small", tone: "faint" }),
              ], { gap: 8 }),
              ui.progress(p.bytes / all[0].bytes),
            ], { key: `place-${i}`, gap: 8, onTap: ["open", p.name] }),
            ...(open ? [ui.card([
              ui.text(`${p.note} ${p.rebuilt ? "Safe to clear: it gets made again." : "Look before you clear it."}`, { size: "small", tone: "muted" }),
              ui.wrap([
                ui.button("Clean up", { key: `clean-${i}`, variant: "primary", disabled: state.finding > 0, onTap: ["clean", p.name] }),
                ui.button(p.paths.length > 1 ? "Copy paths" : "Copy path", { key: `copy-${i}`, variant: "outline", onTap: ["copy", p.name] }),
              ], { gap: 8 }),
            ], { variant: "section", size: "small" })] : []), // a section is inset as the row above it is
          ], { key: `row-${i}` });
        };

        const top = trouble(ui, state);
        if (picked.length) top.push(ui.row([
          ui.text(`${picked.length} selected, ${sum(picked)}`, { weight: "medium", grow: 1 }),
          ui.button("Clean up", { key: "clean-picked", variant: "primary", disabled: state.finding > 0, onTap: ["cleanPicked"] }),
          ui.button("Cancel", { key: "cancel", variant: "ghost", shortcut: "escape", onTap: ["cancel"] }),
        ], { key: "picked", gap: 8 }));

        return page(ui, {
          filters: [["all", "All"], ["rebuilt", "Safe to clear"], ["look", "Look first"]],
          shown: state.shown, tools: [again(ui, state)], top, empty: "Nothing big here.",
          cards: total ? [storage, ...(places.length ? [ui.card([
            ...listed.map(place),
            ...(hidden || (state.more && places.length > FEW) ? [ui.row([ui.spacer(), ui.button(state.more ? "Show less" : `Show ${hidden} more`, { key: "more", variant: "ghost", onTap: ["more"] }), ui.spacer()])] : []),
          ], { key: "places", size: "small" })] : [ui.empty("Nothing big here.", [], { icon: "circle-check", tone: "success" })])] : [],
        });
      },
      on: {
        setUp: (state, ctx) => setUp(mako, ctx, "disk-management", "Disk management"),
        filter(state, ctx, id) { Object.assign(state, { shown: id, open: "", more: false, picked: [] }); },
        open(state, ctx, name) { state.open = state.open === name ? "" : name; },
        more(state) { state.more = !state.more; },
        again: ask,
        find: (state, ctx) => start(state, ctx, "Find and clean", findPrompt(state.view)),
        copy(state, ctx, name) {
          ctx.toast("Copied.");
          return ctx.window.copyText({ text: state.view.places.find((p) => p.name === name).paths.join("\n") });
        },
        clean: (state, ctx, name) => cleanUp(state, ctx, [name]),
        pick(state, ctx, name, on) { state.picked = [...state.picked.filter((other) => other !== name), ...(on === "on" ? [name] : [])]; },
        cancel(state) { state.picked = []; },
        async cleanPicked(state, ctx) {
          await cleanUp(state, ctx, state.picked);
          state.picked = [];
        },
      },
    }));
  },
};
