import { execSync } from "node:child_process";
import { defineConfig } from "vite";

function resolveBuildStamp(): string {
  let sha = process.env.COMMIT_REF?.slice(0, 7) ?? "";
  if (!sha) {
    for (const gitBin of ["git", "/Library/Developer/CommandLineTools/usr/bin/git"]) {
      try {
        sha = execSync(`${gitBin} rev-parse --short HEAD`, { stdio: ["ignore", "pipe", "ignore"] })
          .toString()
          .trim();
        if (sha) break;
      } catch {
        // Try next git binary
      }
    }
  }
  if (!sha) sha = "local";
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${pad(now.getUTCMonth() + 1)}/${pad(now.getUTCDate())} ${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}Z`;
  return `build ${sha} · ${stamp}`;
}

export default defineConfig({
  define: {
    __BUILD_STAMP__: JSON.stringify(resolveBuildStamp()),
  },
});
