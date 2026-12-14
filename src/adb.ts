import { Adb, AdbDaemonTransport } from "@yume-chan/adb";
import AdbWebCredentialStore from "@yume-chan/adb-credential-web";
import { AdbDaemonWebUsbDevice, AdbDaemonWebUsbDeviceManager } from "@yume-chan/adb-daemon-webusb";
import { COMMANDS, type CommandId } from "./commands";

export class UnsupportedError extends Error {}
export class CancelledError extends Error {}
export class BusyError extends Error {}
export class AuthError extends Error {}

export interface CommandResult {
  ok: boolean;
  text: string;
}

export function webUsbSupported(): boolean {
  return AdbDaemonWebUsbDeviceManager.BROWSER !== undefined;
}

/** Opens the browser's own USB picker, then performs the ADB handshake. */
export async function connect(): Promise<Adb> {
  const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
  if (!manager) throw new UnsupportedError("WebUSB is not available in this browser.");

  const device = await manager.requestDevice();
  if (!device) throw new CancelledError("No phone was selected.");

  let connection;
  try {
    connection = await device.connect();
  } catch (e) {
    if (e instanceof AdbDaemonWebUsbDevice.DeviceBusyError) {
      throw new BusyError("Another program (usually a running adb server) is using the phone.");
    }
    throw e;
  }

  try {
    const transport = await AdbDaemonTransport.authenticate({
      serial: device.serial,
      connection,
      credentialStore: new AdbWebCredentialStore("ABC Visualizer Setup"),
    });
    return new Adb(transport);
  } catch (e) {
    throw new AuthError(e instanceof Error ? e.message : String(e));
  }
}

/**
 * Runs ONE allowlisted command. The only input is a CommandId; the argv comes from
 * the frozen table in commands.ts. Do not add an overload that accepts a string.
 */
export async function run(adb: Adb, id: CommandId): Promise<CommandResult> {
  const def = COMMANDS[id];
  if (!def) throw new Error("Unknown command id");
  const sub = adb.subprocess;
  if (sub.shellProtocol) {
    const r = await sub.shellProtocol.spawnWaitText(def.argv);
    return { ok: r.exitCode === 0, text: (r.stdout + r.stderr).trim() };
  }
  // Very old phones have no exit codes; judge by the output instead.
  const out = (await sub.noneProtocol.spawnWaitText(def.argv)).trim();
  return { ok: !/exception|error|denied|not found|unknown/i.test(out), text: out };
}

/** Parses `dumpsys package` output for one permission. Returns undefined if not listed. */
export function isGranted(dumpsys: string, permission: string): boolean | undefined {
  const escaped = permission.replace(/\./g, "\\.");
  const m = new RegExp(escaped + ":\\s*granted=(true|false)").exec(dumpsys);
  return m ? m[1] === "true" : undefined;
}

export async function disconnect(adb: Adb): Promise<void> {
  try {
    await adb.close();
  } catch {
    /* already closed */
  }
}
