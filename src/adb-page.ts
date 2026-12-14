import type { Adb } from "@yume-chan/adb";
import {
  AuthError,
  BusyError,
  CancelledError,
  UnsupportedError,
  connect,
  disconnect,
  isGranted,
  run,
  webUsbSupported,
} from "./adb";
import { COMMANDS, PACKAGE, PERMISSIONS, asShellLine, type CommandId, type PermissionDef } from "./commands";

// Clickjacking guard. The real defence is the frame-ancestors header (see public/_headers);
// this is the belt to that pair of braces. If we are framed, show nothing and stop.
if (window.top !== window.self) {
  document.body.replaceChildren();
  throw new Error("Refusing to run inside a frame");
}

const $ = <T extends HTMLElement>(id: string): T => {
  const e = document.getElementById(id);
  if (!e) throw new Error("missing #" + id);
  return e as T;
};

/** Build elements with textContent only. Never innerHTML. */
function h(tag: string, text?: string, cls?: string): HTMLElement {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

function setStatus(el: HTMLElement, text: string, kind: "" | "good" | "bad" = ""): void {
  el.textContent = text;
  el.className = "status" + (kind ? " " + kind : "");
}

let adb: Adb | undefined;
let brand = "";
let busy = false;

// ---------- static bits ----------

if (!webUsbSupported()) {
  $("unsupported").hidden = false;
  $<HTMLButtonElement>("connect").disabled = true;
}

$("manual-cmds").textContent = PERMISSIONS.map(
  (p) => `# ${p.title}\n${asShellLine(p.grantId)}        # turn on\n${asShellLine(p.revokeId)}       # turn off`,
).join("\n\n");

$("copy").addEventListener("click", async () => {
  const btn = $<HTMLButtonElement>("copy");
  try {
    await navigator.clipboard.writeText($("manual-cmds").textContent ?? "");
    btn.textContent = "Copied";
  } catch {
    btn.textContent = "Select the text and copy it";
  }
  setTimeout(() => (btn.textContent = "Copy"), 2000);
});

// ---------- connect ----------

$("connect").addEventListener("click", async () => {
  const btn = $<HTMLButtonElement>("connect");
  const status = $("connect-status");
  btn.disabled = true;
  setStatus(status, "Waiting for you to pick the phone, then tap Allow on the phone…");
  try {
    adb = await connect();
    setStatus(status, "Connected.", "good");
    await showDevice();
  } catch (e) {
    adb = undefined;
    btn.disabled = false;
    if (e instanceof CancelledError) {
      setStatus(status, "No phone was selected. Click Connect to try again.");
    } else if (e instanceof BusyError) {
      setStatus(
        status,
        "Another program is using the phone. Close Android Studio or any running adb (or run “adb kill-server”), unplug the phone, plug it back in and try again.",
        "bad",
      );
    } else if (e instanceof UnsupportedError) {
      setStatus(status, "This browser can't use USB. Use Chrome or Edge on a computer.", "bad");
    } else if (e instanceof AuthError) {
      setStatus(
        status,
        "The phone didn't accept the connection. Unlock it, replug, and tap Allow on the USB debugging box. (If you tapped Deny before: Developer options → Revoke USB debugging authorizations.)",
        "bad",
      );
    } else {
      setStatus(status, "Couldn't connect: " + (e instanceof Error ? e.message : String(e)), "bad");
    }
  }
});

async function readInfo(a: Adb, id: CommandId): Promise<string> {
  try {
    return (await run(a, id)).text || "unknown";
  } catch {
    return "unknown";
  }
}

async function showDevice(): Promise<void> {
  if (!adb) return;
  const box = $("device");
  const [maker, model, android] = await Promise.all([
    readInfo(adb, "info-brand"),
    readInfo(adb, "info-model"),
    readInfo(adb, "info-android"),
  ]);
  brand = maker;
  box.replaceChildren(h("strong", `${maker} ${model}`), h("span", `  ·  Android ${android}`, "small"));
  box.hidden = false;

  const status = $("connect-status");
  let installed = false;
  try {
    installed = (await run(adb, "check-installed")).text.includes("package:");
  } catch {
    /* handled below */
  }
  if (!installed) {
    setStatus(status, `Connected, but ABC Visualizer (${PACKAGE}) isn't installed on this phone. Install it, open it once, then click Connect again.`, "bad");
    await disconnect(adb);
    adb = undefined;
    $<HTMLButtonElement>("connect").disabled = false;
    return;
  }
  setStatus(status, "Connected. ABC Visualizer is installed.", "good");
  if (/oneplus|oppo|realme/i.test(maker)) {
    box.append(h("p", "OnePlus/OPPO/Realme detected: make sure “Disable permission monitoring” is ON in Developer options before you change anything.", "small"));
  }
  $("step3").hidden = false;
  $("step4").hidden = false;
  await refresh();
}

// ---------- permissions ----------

type State = boolean | undefined;
const states = new Map<string, State>();

async function readStates(): Promise<void> {
  if (!adb) return;
  const dump = (await run(adb, "check-permissions")).text;
  for (const p of PERMISSIONS) states.set(p.permission, isGranted(dump, p.permission));
}

function setBusy(on: boolean): void {
  busy = on;
  for (const b of $("step3").querySelectorAll<HTMLButtonElement>("button")) b.disabled = on;
}

async function refresh(): Promise<void> {
  const status = $("perm-status");
  try {
    await readStates();
    render();
  } catch (e) {
    setStatus(status, "Couldn't read the permissions: " + (e instanceof Error ? e.message : String(e)), "bad");
  }
}

function render(): void {
  const list = $("perms");
  list.replaceChildren();
  for (const p of PERMISSIONS) {
    const state = states.get(p.permission);
    const on = state === true;
    const li = h("li", undefined, "perm");

    const head = h("div", undefined, "perm-head");
    head.append(h("strong", p.title), h("span", on ? "ON" : state === false ? "OFF" : "UNKNOWN", "badge " + (on ? "on" : state === false ? "off" : "unk")));

    const nextId = on ? p.revokeId : p.grantId;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn" + (on ? "" : " primary");
    btn.textContent = on ? "Turn off" : "Turn on";
    btn.disabled = busy;
    btn.addEventListener("click", () => void change(p, nextId));

    li.append(head, h("div", p.why, "why"), h("code", asShellLine(nextId)), btn);
    list.append(li);
  }
}

function failureHint(): string {
  return /oneplus|oppo|realme/i.test(brand)
    ? " On OnePlus/OPPO/Realme, turn on “Disable permission monitoring” in Developer options and try again."
    : /xiaomi|redmi|poco/i.test(brand)
      ? " On Xiaomi, turn on “USB debugging (Security settings)” in Developer options and try again."
      : "";
}

async function apply(id: CommandId): Promise<string | undefined> {
  if (!adb) return "Not connected.";
  try {
    const r = await run(adb, id);
    return r.ok ? undefined : r.text || "refused";
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

async function change(p: PermissionDef, id: CommandId): Promise<void> {
  const status = $("perm-status");
  const turningOff = COMMANDS[id].kind === "revoke";
  setBusy(true);
  setStatus(status, `${turningOff ? "Turning off" : "Turning on"} ${p.short}…`);
  const err = await apply(id);
  if (err) {
    setStatus(status, `Couldn't change ${p.short}: ${err}.${failureHint()}`, "bad");
  }
  await refresh();
  const now = states.get(p.permission);
  if (!err) {
    const worked = turningOff ? now !== true : now === true;
    setStatus(
      status,
      worked
        ? `${p.short} is now ${turningOff ? "OFF. " + p.offNote : "ON."}`
        : `The phone accepted the command, but ${p.short} still isn't ${turningOff ? "off" : "on"}.${failureHint()}`,
      worked ? "good" : "bad",
    );
  }
  setBusy(false);
  render();
}

$("all-on").addEventListener("click", async () => {
  const status = $("perm-status");
  setBusy(true);
  setStatus(status, "Turning everything on…");
  let failed = "";
  for (const p of PERMISSIONS) {
    if (states.get(p.permission) === true) continue;
    const err = await apply(p.grantId);
    if (err) failed += ` ${p.short}: ${err}.`;
  }
  await refresh();
  const allOn = PERMISSIONS.every((p) => states.get(p.permission) === true);
  setStatus(
    status,
    allOn ? "Everything is on. You can unplug the phone and open ABC Visualizer." : `Not everything turned on.${failed}${failureHint()}`,
    allOn ? "good" : "bad",
  );
  setBusy(false);
  render();
});

$("refresh").addEventListener("click", async () => {
  setBusy(true);
  setStatus($("perm-status"), "");
  await refresh();
  setBusy(false);
  render();
});

$("disconnect").addEventListener("click", async () => {
  if (adb) await disconnect(adb);
  adb = undefined;
  states.clear();
  $("step3").hidden = true;
  $("step4").hidden = true;
  $("device").hidden = true;
  $<HTMLButtonElement>("connect").disabled = false;
  setStatus($("connect-status"), "Disconnected. You can unplug the phone.");
});

window.addEventListener("pagehide", () => {
  if (adb) void disconnect(adb);
});
