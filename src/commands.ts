// THE ALLOWLIST. This is the only list of things this site can ever run on a phone.
// There is no code path that sends any other string to the device: every command is
// a frozen constant here, looked up by id. Nothing from the URL, form fields or the
// network is ever put into a command.

export const PACKAGE = "com.blueflame.abcvisualizer";

export type CommandId =
  | "info-brand"
  | "info-model"
  | "info-android"
  | "check-installed"
  | "check-permissions"
  | "grant-dump"
  | "revoke-dump"
  | "grant-record-audio"
  | "revoke-record-audio"
  | "grant-notifications"
  | "revoke-notifications";

export interface CommandDef {
  readonly id: CommandId;
  /** Exact argv sent to the phone's shell (each element is quoted separately). */
  readonly argv: readonly string[];
  readonly kind: "info" | "check" | "grant" | "revoke";
  readonly label: string;
  readonly why: string;
}

const def = (d: CommandDef): CommandDef => Object.freeze({ ...d, argv: Object.freeze([...d.argv]) });

const pm = (verb: "grant" | "revoke", permission: string): readonly string[] => ["pm", verb, PACKAGE, permission];

export interface PermissionDef {
  readonly permission: string;
  readonly short: string;
  readonly title: string;
  readonly why: string;
  /** Shown before turning it off. */
  readonly offNote: string;
  readonly grantId: CommandId;
  readonly revokeId: CommandId;
}

export const PERMISSIONS: readonly PermissionDef[] = Object.freeze([
  {
    permission: "android.permission.DUMP",
    short: "DUMP",
    title: "Read audio-session info",
    why: "Lets the app find your music player's audio session so it can follow it. Android only allows this through a computer or Shizuku.",
    offNote: "The app can no longer find the player's audio session by itself.",
    grantId: "grant-dump",
    revokeId: "revoke-dump",
  },
  {
    permission: "android.permission.RECORD_AUDIO",
    short: "RECORD_AUDIO",
    title: "Analyse the sound",
    why: "Needed to analyse the music. The app can also ask you for this itself.",
    offNote: "Android may close the app, and the visualizer stops reacting to music until you allow it again.",
    grantId: "grant-record-audio",
    revokeId: "revoke-record-audio",
  },
  {
    permission: "android.permission.POST_NOTIFICATIONS",
    short: "POST_NOTIFICATIONS",
    title: "Show the running notification",
    why: "Shows the notification while the visualizer is active. The app can also ask you for this itself.",
    offNote: "The app's notification is hidden while it runs.",
    grantId: "grant-notifications",
    revokeId: "revoke-notifications",
  },
] as const satisfies readonly PermissionDef[]);

export const COMMANDS: Readonly<Record<CommandId, CommandDef>> = Object.freeze({
  "info-brand": def({
    id: "info-brand",
    argv: ["getprop", "ro.product.manufacturer"],
    kind: "info",
    label: "Read phone maker",
    why: "Read-only. Lets us show brand-specific tips (for example OnePlus).",
  }),
  "info-model": def({
    id: "info-model",
    argv: ["getprop", "ro.product.model"],
    kind: "info",
    label: "Read phone model",
    why: "Read-only. Shown back to you so you know the right phone is connected.",
  }),
  "info-android": def({
    id: "info-android",
    argv: ["getprop", "ro.build.version.release"],
    kind: "info",
    label: "Read Android version",
    why: "Read-only. ABC Visualizer needs Android 10 or newer.",
  }),
  "check-installed": def({
    id: "check-installed",
    argv: ["pm", "path", PACKAGE],
    kind: "check",
    label: "Check the app is installed",
    why: "Read-only. Prints where the app is installed, or nothing if it is missing.",
  }),
  "check-permissions": def({
    id: "check-permissions",
    argv: ["dumpsys", "package", PACKAGE],
    kind: "check",
    label: "Check which permissions are on",
    why: "Read-only. The page only looks for the permission lines and ignores the rest.",
  }),
  "grant-dump": def({ id: "grant-dump", argv: pm("grant", "android.permission.DUMP"), kind: "grant", label: "Turn on DUMP", why: "Allow reading audio-session info." }),
  "revoke-dump": def({ id: "revoke-dump", argv: pm("revoke", "android.permission.DUMP"), kind: "revoke", label: "Turn off DUMP", why: "Take back audio-session access." }),
  "grant-record-audio": def({ id: "grant-record-audio", argv: pm("grant", "android.permission.RECORD_AUDIO"), kind: "grant", label: "Turn on RECORD_AUDIO", why: "Allow audio analysis." }),
  "revoke-record-audio": def({ id: "revoke-record-audio", argv: pm("revoke", "android.permission.RECORD_AUDIO"), kind: "revoke", label: "Turn off RECORD_AUDIO", why: "Take back audio analysis." }),
  "grant-notifications": def({ id: "grant-notifications", argv: pm("grant", "android.permission.POST_NOTIFICATIONS"), kind: "grant", label: "Turn on POST_NOTIFICATIONS", why: "Allow the running notification." }),
  "revoke-notifications": def({ id: "revoke-notifications", argv: pm("revoke", "android.permission.POST_NOTIFICATIONS"), kind: "revoke", label: "Turn off POST_NOTIFICATIONS", why: "Take back the notification permission." }),
});

/** What a person would type on a computer for the same command. */
export function asShellLine(id: CommandId): string {
  return "adb shell " + COMMANDS[id].argv.join(" ");
}
