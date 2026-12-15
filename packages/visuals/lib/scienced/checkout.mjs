// The Scienced checkout every Scienced unit is built and shot with: one variable, one default, one pinned
// commit. A detached checkout of AntanasMisiunas/scienced at SCIENCED_PIN with its dependencies installed:
//   D=~/.cache/slidev-visuals/scienced-prod
//   git -C <scienced clone> worktree add --detach $D da3c6b3 && (cd $D && pnpm install --frozen-lockfile)
// The default is beside the library's data cache, so it survives a reboot (until 15 Dec 2026 it was
// /tmp/scienced-prod; a checkout left there is used with SLIDEV_VISUALS_SCIENCED=/tmp/scienced-prod).
// The shell scripts (build.sh, check.sh) read the same variable and default; test/visuals.test.mjs checks
// that they and this file agree.
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const SCIENCED_PIN = 'da3c6b3';
export const sciencedDir = (env = process.env) => env.SLIDEV_VISUALS_SCIENCED || join(env.XDG_CACHE_HOME || join(env.HOME || homedir(), '.cache'), 'slidev-visuals', 'scienced-prod');

// The checkout's commit (7 characters); throws unless it is the pinned one.
export function sciencedCheckout(env = process.env) {
  const dir = sciencedDir(env);
  let have = '';
  try { have = execFileSync('git', ['-C', dir, 'rev-parse', '--short=7', 'HEAD']).toString().trim(); } catch { /* not a checkout */ }
  if (have !== SCIENCED_PIN) throw new Error(`the Scienced checkout at ${dir} is at '${have || 'none'}', not ${SCIENCED_PIN} (set SLIDEV_VISUALS_SCIENCED to one)`);
  return { dir, commit: have };
}
