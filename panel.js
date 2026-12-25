// The look of Mako's Needs you page: a bar of filters, then bordered cards.

export function ago(ms) {
  const minutes = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 60 / 24)}d ago`;
}

// size "large" is what gives a panel the exact sizes and margins of Mako's own Needs you page.
// Only my build of Mako does that; another one draws the panel in its usual sizes.

// filters: [id, label, count]. The one shown is filled, the others have no frame.
export function page(ui, { filters, shown, tools = [], top = [], cards, empty }) {
  return ui.column([
    ui.toolbar([
      ...filters.map(([id, label, count]) => ui.button(count ? `${label} (${count})` : label, { key: `filter-${id}`, variant: id === shown ? "primary" : "ghost", onTap: ["filter", id] })),
      ui.spacer(),
      ...tools,
    ], { gap: 6 }),
    ...(top.length ? [ui.card(top, { variant: "ghost" })] : []),
    cards.length ? ui.scroll(cards, { grow: 1, gap: 12 }) : ui.empty(empty, [], { icon: "circle-check", tone: "success", grow: 1 }),
  ], { fill: true, size: "large" });
}

// A page with a bar of buttons over one thing to read.
export const reader = (ui, tools, children) => ui.column([
  ui.toolbar(tools, { gap: 6 }),
  ui.scroll(children, { key: "message", grow: 1, gap: 12 }),
], { fill: true, size: "large" });

const FEW = 6; // rows listed before "Show more"

// One card holding a row for each thing. state.more and the "more" message belong to it.
export const list = (ui, state, rows) => ui.card([
  ...(state.more ? rows : rows.slice(0, FEW)),
  ...(rows.length > FEW ? [ui.row([ui.spacer(), ui.button(state.more ? "Show less" : `Show ${rows.length - FEW} more`, { key: "more", variant: "ghost", onTap: ["more"] }), ui.spacer()])] : []),
], { key: "list", size: "small" });

// A row: its title over one quiet line. Tapping it sends "open", and only the open one shows its details.
export function item(ui, { key, id, open, title, badge, tone, line, details }) {
  return ui.column([
    ui.column([
      ui.row([
        ui.text(title, { variant: "heading", grow: 1, tooltip: title }),
        ui.icon(open ? "chevron-up" : "chevron-down", { size: "small", tone: "faint" }),
      ], { gap: 8 }),
      ui.row([
        ui.text(line, { size: "small", tone: "muted", grow: 1 }),
        ...(badge ? [ui.pill(badge, { variant: "soft", tone: tone || "muted" })] : []),
      ], { gap: 8 }),
    ], { key, gap: 8, onTap: ["open", id] }),
    ...(open ? [ui.card(details(), { variant: "section", size: "small" })] : []), // a section is inset as the row above it is
  ], { key: `${key}-box` });
}

// Mako gives an updated panel the state its old version saved. This fills in what that lacks.
export function lasting(panel) {
  const whole = (state) => {
    for (const [key, value] of Object.entries(panel.state)) if (state[key] === undefined) state[key] = JSON.parse(JSON.stringify(value));
    return state;
  };
  return { ...panel, load: (state, ctx) => panel.load(whole(state), ctx), render: (state, ui, ctx) => panel.render(whole(state), ui, ctx) };
}

export async function readJson(ctx, file, otherwise) {
  try {
    const found = await ctx.datafs.read(file);
    return found.text ? JSON.parse(found.text) : otherwise;
  } catch (e) {
    if (e.code !== "not-found") console.log(`Couldn't read ${file}:`, e.message);
    return otherwise;
  }
}

// Opens Mako's New session window with the prompt filled in. Nothing starts until you press Start there.
export async function newSession(ctx, folder, prompt) {
  try {
    await ctx.window.newSession({ folder, prompt });
  } catch (e) {
    console.log("No new session:", e.message);
    await ctx.window.copyText({ text: prompt });
    ctx.toast("Mako can't open that folder, so the prompt was copied instead.");
  }
}

// --- The helper: plugins can't run programs, so macOS runs helper/helper.mjs when a file lands in "in" ---

const SILENT_MS = 90000;
let count = 0;

// job is the helper's name for the question. Its answer lands in the file of that name.
export async function ask(state, ctx, job = "view", about = {}) {
  state.askedAt = Date.now();
  await ctx.datafs.write(`in/${job}-${state.askedAt}-${count++}.json`, JSON.stringify(about), { makeDirs: true });
}

// Reads the helper's last answer, and asks for a new one when it's older than maxAge.
export async function follow(state, ctx, maxAge, job = "view") {
  state.view = await readJson(ctx, `${job}.json`, null) ?? state.view;
  const at = state.view?.at ?? 0;
  if (at >= state.askedAt) state.askedAt = 0;
  if (!state.askedAt && Date.now() - at > maxAge) await ask(state, ctx, job);
  state.silent = state.askedAt > 0 && Date.now() - state.askedAt > SILENT_MS;
}

// The helper tells the panel to look when it's done. This is for when it can't: 15 seconds is the shortest Mako allows.
export const pace = (state) => (state.askedAt && !state.silent ? 15 : 60);

export const again = (ui, state) => (state.askedAt && !state.silent
  ? ui.progress(0, { variant: "spinner" })
  : ui.button("", { key: "again", icon: "refresh-cw", variant: "ghost", tooltip: "Check again", onTap: ["again"] }));

// What stands above the cards when something is wrong.
export function trouble(ui, state) {
  if (state.silent) return [
    ui.alert("The helper isn't answering", [], { tone: "warning", description: "Set it up again, then check again." }),
    ui.row([ui.button("Set up", { key: "set-up", variant: "primary", onTap: ["setUp"] })]),
  ];
  if (state.view?.error) return [ui.alert("The last check failed", [], { tone: "warning", description: state.view.error })];
  return [];
}

export const loading = (ui) => ui.column([ui.progress(0, { variant: "spinner", text: "Looking" })]);
