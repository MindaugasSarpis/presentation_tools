# Videos on Cloudflare R2: plan

23 December 2026. Preparation only: no account, nothing uploaded, no live page
changed. Branch `cloudflare-prep`.

What: a second home for the decks' video files. An R2 bucket behind one base
address (the CDN) is tried before the GitHub release; the release stays as
the fallback, and the local copy stays last.

Files here:

- `plan.md`: this file
- `inventory-talks.md`, `inventory-course.md`: what the live pages play, what nothing uses
- `rewrite-release-urls.mjs`: points a deck built on an older engine at the CDN (§3, "Old pinned decks")
- the CLI: `slidev-videos r2-publish`, `r2-check` (README, "R2 target")
- the players: `components/video-dust/sources.js`, `packages/stage/stage/fallback.js` (`plateRemotes`, `plateHung`)

## 1. Facts

Read on 23 Dec 2026 from the vendors' pages; the page date is the one the page
gives.

### R2

| Question | Answer | Source and the deciding sentence |
|---|---|---|
| Free amount | 10 GB-month storage, 1 million Class A (writes, lists), 10 million Class B (reads) a month; Standard storage only | [R2 pricing](https://developers.cloudflare.com/r2/pricing/) (15 Dec 2026) |
| Price above it | Standard storage 0.0185 USD/GB-month for new subscriptions from 1 Jan 2027 (was 0.015); Class A 4.50 USD/million, Class B 0.36 USD/million | same page: "R2 Standard storage pricing is changing from $0.015 / GB-month to $0.0185 / GB-month." |
| Egress | free | same page: "There are no charges for egress for any storage class." |
| Card needed? | **Not confirmed.** R2 needs a "checkout" | [Get started](https://developers.cloudflare.com/r2/get-started/) (12 Nov 2026): "Complete the checkout flow to add an R2 subscription to your account."; [API tokens](https://developers.cloudflare.com/r2/api/tokens/): "You must purchase R2 before you can generate an API token." Expect a card or PayPal at checkout. |
| r2.dev address | rate-limited, development only, no cache | [Public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) (19 Dec 2026): "This endpoint is intended for non-production traffic."; "Public access through r2.dev subdomains is rate-limited and should only be used for development purposes." Caching "not available when using the r2.dev development url". |
| What serving needs | a custom domain whose zone is on Cloudflare in the same account, or a Worker | same page: "The domain being used must have been added as a zone in the same account as the R2 bucket." Plan needed for that zone: **not confirmed** (the pages name none). |
| Worker on workers.dev | Free plan: 100,000 requests a day, then Error 1027 until midnight UTC | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) (22 Dec 2026) |
| Range requests | S3 GetObject supports `Range`; the CDN serves `Range` "from complete or partial cached files" | [S3 API](https://developers.cloudflare.com/r2/api/s3/api/); [Default cache behavior](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/) (22 Dec 2026). Range on a public bucket's custom domain: **not stated on the R2 pages**; the test in §6 checks it (206). |
| Cache size limit | Free, Pro, Business: 512 MB per file is cached; mp4 is cached by extension | same cache page: "Free, Pro and Business customers have a limit of 512 MB." Files above are served, uncached. |
| Content-Type, Cache-Control | set per object at upload (system metadata) | S3 API page, PutObject: "Content-Type", "Cache-Control" |
| CORS | per bucket: AllowedOrigins, AllowedMethods, AllowedHeaders, ExposeHeaders, MaxAgeSeconds | [CORS](https://developers.cloudflare.com/r2/buckets/cors/) (8 Dec 2026) |
| Object size | 5 TiB; one PUT up to 5 GiB; multipart above | [R2 limits](https://developers.cloudflare.com/r2/platform/limits/) |
| Token for one bucket | yes, for the two Object permissions | [API tokens](https://developers.cloudflare.com/r2/api/tokens/) (1 Oct 2026): "If you select the Object Read and Write or Object Read only permissions, you can scope your token to a set of buckets." It yields an Access Key ID, a Secret Access Key and the endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`. |

### Terms on video

[Service-specific terms](https://www.cloudflare.com/service-specific-terms-application-services/)
(14 Dec 2026), CDN section: "Unless you are an Enterprise customer, Cloudflare
offers specific Paid Services (e.g., the Developer Platform, Images, and Stream)
that you must use in order to serve video and other large files via the CDN."
R2 is part of the Developer Platform, so video from an R2 bucket (custom domain
or Worker) is the use the terms point to. The terms say nothing on Pages and
video; Pages could not hold our clips anyway (25 MiB per file, below).

### Limits elsewhere

- GitHub releases: "Each file included in a release must be under 2 GiB", no
  limit on total size or bandwidth. GitHub Pages: 1 GB a site, 100 GB a month
  soft bandwidth ([Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)).
- Cloudflare Pages: "The maximum file size for a single Cloudflare Pages site
  asset is 25 MiB" ([Pages limits](https://developers.cloudflare.com/pages/platform/limits/),
  28 Nov 2026), so it cannot hold the clips.

## 2. Inventory

Details: `inventory-talks.md`, `inventory-course.md`.

| What | On releases | Played by live pages | Not played |
|---|--:|--:|--:|
| Talks (`cern_outreach_talks`, 13 releases, 248 files) | 6.49 GB | 4.86 GB | 1.63 GB (59 files) |
| Course `videos` (53 files) | 3.34 GB | 1.54 GB (released decks 01-09) | 1.80 GB (21 files) |
| Shared library (`slidev-videos`) | 1.81 GB | 1.46 GB | 0.35 GB |

What the live pages play: 4.86 + 1.54 + 1.46 = **7.86 GB**, inside the 10 GB
free. Everything on those releases: 11.6 GB, about 0.03 USD a month above the
free amount.

- Largest file a live page plays: the course's `ff_zoom_master.mp4`, 252 MB.
  The only file over the 512 MB cache limit, `How_Computer_Memory_Works.mp4`
  (619 MB), is not played by a released deck; served from R2 it would be
  uncached (still free).
- The talks' plates (`NN-plate.mp4`) are named at run time, so they count as
  used when the talk's manifest lists them (`generated = true`).
- Built JS carries HTML comments, so a name only in a comment counts as used
  for the talks: their list of files not played errs on the side of keeping.

## 3. Design

### Bucket and keys

One bucket, `media`. The key mirrors the GitHub release address:

    https://github.com/<owner>/<repo>/releases/download/<tag>/<file>
    <cdn>/<repo>/<tag>/<file>

e.g. `cern_outreach_talks/videos-2026-11-18-tokyo/globe.mp4`,
`CERN_lessons_on_data_analysis/videos/atoms.mp4`,
`slidev-videos/videos-shared/<file>`. One folder per course or talk, because
each talk has its own release tag. The rule is mechanical (`cdnFromRelease`),
so an old address maps to the new one without a table.

A name never changes content. Every object is uploaded with
`Cache-Control: public, max-age=31536000, immutable`, its `Content-Type` from
the extension and its sha256 in the object's metadata. `r2-publish` refuses to
upload other bytes under an existing name: a new encode gets a new name
(`close2.mp4`, as the talks already do). Nothing ever deletes or overwrites.

### One base address, set in one place

- Build time: `VITE_VIDEO_CDN=https://media.<domain>`, set once per repository
  as a GitHub Actions variable (`VIDEO_CDN`) and passed by the deploy workflow
  to every build. A deck can override it in its headmatter (`videos.cdn`, or
  `false` for none).
- Upload time: the owner's `~/.config/slidev-videos/r2.env` holds the key, the
  secret, `R2_ENDPOINT` (it names the Cloudflare account, so it stays out of
  the repositories) and `R2_BUCKET`. `cdn_base` in the root `videos.toml`
  records the public address for `r2-check --public`.

### The order players try

`components/video-dust/sources.js` (`clipChain`) and the stage's
`plateRemotes`, the same rule:

1. the CDN copy of the deck's release: `<cdn>/<repo>/<tag>/<file>`
2. the deck's GitHub release (`videos.github: false` or `VITE_VIDEO_GITHUB=0`
   drops it, for a release that no longer answers)
3. the same two for the shared library (its own switch:
   `videos.sharedGithub: false` or `VITE_VIDEO_SHARED_GITHUB=0`)
4. the local copy (`public/videos/`)

In dev, and in a build with `VITE_VIDEOS_LOCAL_FIRST=1`, the local copy comes
first. Without `VITE_VIDEO_CDN` the chain is what it was. The player walks the
chain on a `NETWORK_NO_SOURCE` error, as before, and a watchdog moves on from a
CDN source that hangs: no error, no metadata and nothing received for 6 s
(`sourceHung`, `plateWatchStep`; a host that accepts the connection and never
answers, a venue proxy holding a new domain). Only the CDN is watched, so a
slow release waits as it did before. The clock holds while the page is hidden
(a browser defers media there), starts again for a new element or a revisited
plate, and a CDN source with no remote source after it (the release switched
off, no shared library) is never passed on: the deck's own copies after it may
not exist in a deploy. With the deck's own release off, the own CDN source is
still passed on to the shared library's tiers: the player cannot tell a deck
clip from a shared one; a shared clip then plays from the shared release, and
a deck clip behind a hung CDN would not play either way. A source passed on stays passed on for
that player. `scripts/smoke-cdn.mjs` (CI) plays the example deck against a
local stand-in CDN that works, answers 404, sends no CORS header, hangs, sends
slowly (kept), and hangs in a hidden page (kept).

### Offline from the laptop

Unchanged: `pnpm venue` / a `--keep-videos` build copies the clips into the
build and sets `VITE_VIDEOS_LOCAL_FIRST=1`, so the local file is first and no
network is touched. Getting the files onto the laptop: `videos:pull` from the
release, or `rclone`/`aws s3 sync` from the bucket with a read-only token. A
`r2-pull` command is not built yet (open item).

### CORS

A video from another origin can be shown, but its frames can only be read
(WebGL texture, the dust's `stripFrame`, stills) if it was fetched with CORS.
The player sets `crossorigin="anonymous"` while the source is the CDN
(`isCdnUrl`), so every CDN clip needs the CORS header, not only the 3D ones;
GitHub's release sends none, so it is fetched without.

- The bucket's CORS policy: `AllowedOrigins: ["*"]`, `GET` and `HEAD`, the
  `Range` header. The files are public and no credentials are sent, so `*`
  costs nothing and covers every origin a deck is opened from (the site, the
  dev and preview ports, `127.0.0.1`, a venue zip's local server).
- A cache that keeps one answer per URL can hand an answer without the CORS
  header (asked for by a plate, which is fetched without CORS) to a CDN clip
  that needs it; Chromium then fails the clip with a format error from its own
  cache (seen in the review). A Transform Rule on the media hostname that sets
  `Access-Control-Allow-Origin: *` on every response removes that case.
  `r2-check --public` asks each file without an Origin and then with one.

### Old pinned decks

Delivered talks pin engines from v0.3.3 to rc.11, none of which knows
`VITE_VIDEO_CDN`. Each builds its release address from the same template
literal, `` `https://github.com/${repo}/releases/download/${tag}` `` (the
player's `dl()`, the stage's `plateRelease`), and tries that address once:
one remote tier per release, then the shared library's, then the local copy.
So an old deck cannot try the CDN and then the release without a code change:
pointing its tier at the CDN replaces the release.

Options:

- **A (recommended).** Leave the old decks on GitHub. They play from the
  release as long as it answers; new and rebuilt decks on a CDN-aware engine
  get the CDN first and the release as the fallback. An old deck is pointed at
  the CDN only on the day its release stops answering, with
  `rewrite-release-urls.mjs --drop-github`, after `r2-check --public` has
  passed for its files. On that day the release is no fallback anyway.
- **B.** Rewrite them now and make the CDN fall back by itself: a Worker on the
  media hostname answers a file R2 lacks with a 302 to the release. That covers
  a file missing from the bucket, not a CDN that is down or hangs, and it is a
  Worker to keep.
- **C.** Rebuild the old decks on a CDN-aware engine. That changes their
  engine version, which delivered talks keep (not done).

`rewrite-release-urls.mjs` follows A: without `--drop-github` it changes
nothing and reports how many templates it found; it never changes a CDN-aware
build (one that reads `VITE_VIDEO_GITHUB`); it writes all files or none, each
changed file must still parse; it exits 0 when there is nothing to do, 2 on an
unknown option, a missing value or no such directory; `--repos` matches in any
case. In the
talks repo's `deploy.yml`, on that day, one step after the build, run on a
cache hit too (a site restored from the cache is rewritten again, and with the
variable unset it is left alone):

```yaml
- name: Videos from the CDN (older engines)
  if: vars.VIDEO_CDN != '' && vars.VIDEO_GITHUB_OFF == '1'
  run: node scripts/rewrite-release-urls.mjs "site/${TALK}" --cdn "${{ vars.VIDEO_CDN }}" --drop-github --repos MindaugasSarpis/cern_outreach_talks
```

The step rewrites the site after `actions/cache/save`, or the cache key gets
`vars.VIDEO_CDN` and `vars.VIDEO_GITHUB_OFF`: otherwise unsetting them would
deploy the rewritten copy from the cache. The script is copied into the talks
repo's `scripts/` (it is not there today). Tried on OpenData (v0.8.1): §6.

The course's player has its address as a fixed string, so it needs its own
small change (§4).

### Going back

- Unset `VIDEO_CDN` (talks) or `VITE_VIDEO_CDN` (course, decks) and rebuild
  without the site cache: the decks play from the releases again. The release
  files are never deleted, so this stays possible.
- The bucket's contents are a copy; deleting the bucket loses nothing that is
  not on the releases.
- With an own domain, the address can point to another host later without a
  rebuild.

## 4. The tool

`slidev-videos r2-publish` and `r2-check` (README, "R2 target"):

- S3 API with boto3 (`pip install 'slidev-videos[r2]'`). Settings, first found
  wins: the environment, the owner's `r2.env` (outside any repository,
  readable by its owner only), `[defaults]` in `videos.toml`. The key and the
  secret come only from the first two; the endpoint is never printed.
- Dry run unless `--yes`; `--only NAME…`; `--from-release` takes the bytes from
  the GitHub release (most local video folders are empty) and checks them
  against the release's sha256 digest before upload. A local file goes up only
  when the release's digest for its name matches it (no digest: refused, use
  `--from-release`).
- The bucket is checked first (read-only); an S3 error is one line and exit 2,
  with the endpoint shown as where it came from, never its address.
- sha256 per file; same name with other bytes is refused; an object of the
  same size without a sha256 and with a multipart ETag (another tool's upload)
  is "unknown" and left as it is; nothing is deleted.
- `r2-check [--json] [--public]`: per manifest name, same / different /
  unknown / missing on R2, against the release's digest (what the fallback
  serves; a local file that differs from it is flagged), and objects under the
  prefix the manifest does not list. A release asset without a digest is
  compared by the local file, or else is "unknown". Exit 1 when anything is
  not "same", a local file differs, or nothing was compared; 2 when the
  release cannot be listed. `--public` asks `<cdn_base>/<key>` for one byte
  without and then with an Origin: 206, the content type, no
  `Content-Encoding`, and on the second an answer below 400 with
  `Access-Control-Allow-Origin` `*` or that origin.
- Tests: `tests/test_r2.py` against moto's local S3 server (a real HTTP
  endpoint) and a local stand-in for the public address. CI installs
  `.[r2,test]`.

### The course

The course has its own `scripts/videos.py`, but its manifest has the format the
CLI reads. A short `videos.toml` at the course root is enough for
`r2-publish --from-release` and `r2-check` (dry run tried on a copy):

```toml
[project]
slides_dir = "lectures/content"
public_dir = "lectures/content/public"
manifest   = "videos/manifest.toml"
[defaults]
repo        = "MindaugasSarpis/CERN_lessons_on_data_analysis"
release_tag = "videos"
shared      = false
cdn_base    = "https://media.<domain>"
```

What the course also needs (its repository; not changed here):

1. `lectures/content/components/VideoPlayer.vue`: `REMOTE_BASE` is a fixed
   string. Read `import.meta.env.VITE_VIDEO_CDN` and try
   `<cdn>/CERN_lessons_on_data_analysis/videos/<src>` first, the release
   second, with a watchdog as here; `crossorigin="anonymous"` for the CDN
   source.
2. `.github/workflows/qa.yml`: pass `VITE_VIDEO_CDN: ${{ vars.VIDEO_CDN }}` to the build.

## 5. Tests

### Done here (local stand-ins, nothing real)

- Player: `test/sources.test.mjs`, `test/rewrite-release-urls.test.mjs`,
  `scripts/smoke-cdn.mjs` (Chromium: the CDN tier works, 404, no CORS, hangs;
  the rewrite leaves a CDN-aware build alone); stage `fallback.test.mjs`,
  `modes.test.mjs`.
- CLI: `tests/test_r2.py`.
- Old pinned talk, 23 Dec 2026: OpenData rebuilt from `main` of the talks repo
  on its v0.8.1 pin (`pnpm build`, unchanged), then the rewrite (1 template,
  the bundle still parses). Served beside a local range-capable stand-in CDN
  holding the talk's two release files. In Chromium:
  - slide 3, the talk's own `cern_footage_2022_013_001_1080p_lhc.mp4`: played
    from `http://127.0.0.1:8788/cern_outreach_talks/videos-2026-10-00-opendata/…`
    (readyState 4, 1920 wide; range requests `bytes=0-` and `bytes=9437184-`);
  - slide 2, the shared library's `cern_overview_short.mp4`: the old player
    asks the talk's own folder first, got a 404 from the CDN, and played it from
    GitHub's `videos-shared` release (the old engine's order, unchanged).
  So with only the talk's own files on R2, an old deck costs one 404 per shared
  clip before it plays; uploading the shared library too removes that.

### Before anything moves (after the owner's steps)

1. `r2-check` for one lecture (L01) and one talk (Tokyo): reads the bucket.
2. `r2-publish --from-release` dry run, then `--yes`, for those two only.
3. `r2-check --public` for both; and from outside, per file: `curl -sI
   <cdn>/<key>` → 200, `Content-Type: video/mp4`, `Cache-Control: … immutable`,
   no `Content-Encoding`; `curl -s -r 0-1023 -o /dev/null -w '%{http_code}'`
   → 206; first without and then with `-H 'Origin: https://mindaugassarpis.github.io'`
   → `Access-Control-Allow-Origin` on the second.
4. Build L01 with `VITE_VIDEO_CDN` and Tokyo on a CDN-aware pin on a test
   branch (not deployed to the live site); Chromium plays every clip from the
   CDN (`currentSrc`), seeking works, the dust/stills read frames on the CDN
   source. The owner opens the two once on the MacBook in Safari.
5. Only then: the rest and the live deploys.
