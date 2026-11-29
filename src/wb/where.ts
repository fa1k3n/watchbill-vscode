import { existsSync } from "node:fs";

/** Whether this VS Code runs in Flatpak's sandbox. */
export function isFlatpak(): boolean {
  return Boolean(process.env.FLATPAK_ID) || existsSync("/.flatpak-info");
}
