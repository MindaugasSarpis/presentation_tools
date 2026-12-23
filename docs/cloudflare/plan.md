# Videos on Cloudflare R2: plan

23 December 2026. Preparation only: no account, nothing uploaded, no live page
changed. Branch `cloudflare-prep`, for review with rc.11.

Why: if `cern_outreach_talks` and `CERN_lessons_on_data_analysis` become
private repositories, their release files need a GitHub login, and the public
decks that play them stop playing. The GitHub Pages sites can stay public with
GitHub Pro; the videos move to an R2 bucket behind one base address.

Files here:

- `plan.md`: this file
- `inventory-talks.md`, `inventory-course.md`: what the live pages play, what nothing uses
- `rewrite-release-urls.mjs`: points an already built deck of any engine version at the CDN
- the CLI: `slidev-videos r2-publish`, `r2-check` (README, "R2 target")
- the players: `components/video-dust/sources.js`, `packages/stage/stage/fallback.js` (`plateRemotes`)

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

### Cloudflare Pages

[Pages limits](https://developers.cloudflare.com/pages/platform/limits/) (28 Nov 2026):
"The maximum file size for a single Cloudflare Pages site asset is 25 MiB";
20,000 files a site on Free; 500 builds a month; one build at a time;
"Builds time out after 20 minutes"; 100 custom domains a project. Private
GitHub repositories with the Git integration on Free: **not stated outright**
(the limits page: "you can manage both public and private repositories");
direct upload with Wrangler from a GitHub Action does not need the integration.
"If you deploy using the Git integration, you cannot switch to Direct Upload later."

### GitHub

- Private repository release files: GitHub's docs say "Anyone with read access
  to a repository can view and compare releases"
  ([About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)).
  A sentence that says in so many words "a private repository's asset needs
  authentication" was **not found**; read access to a private repository is
  only given to signed-in users with access, so a browser in the audience gets
  a 404.
- Pages from a private repository: the site is public; a private (login) site
  needs an organization on Enterprise Cloud
  ([GitHub's plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans):
  "To publish a GitHub Pages site privately, you need to have an organization
  account. Additionally, your organization must use GitHub Enterprise Cloud.").
  That Pro (not Free) is what allows Pages from a private repository is how the
  plans page is arranged (the note sits under GitHub Pro), but the exact
  sentence was **not captured**; check it on the plans page before paying. The
  Pro price is **not on** https://github.com/pricing as read (it lists Free,
  Team, Enterprise).
- [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits):
  1 GB a site, 100 GB a month soft bandwidth, deployments time out after 10 minutes.
- Releases: "Each file included in a release must be under 2 GiB" and no limit
  on total size or bandwidth.

## 2. Inventory

Details: `inventory-talks.md`, `inventory-course.md`.

| What | On releases | Played by live pages | Unused |
|---|--:|--:|--:|
| Talks (`cern_outreach_talks`, 13 releases, 248 files) | 6.49 GB | 4.86 GB | 1.63 GB (59 files) |
| Course `videos` (53 files) | 3.34 GB | 1.54 GB in released decks 01–09, + 0.62 GB in draft deck 15 | 1.18 GB (20 files) |
| Course `ataskaita-2026-10-30` (19 PDFs) | 0.25 GB | 0.25 GB, linked from the unlisted /ataskaita/ page | 0 |
| Shared library (`slidev-videos`, public, stays) | 1.81 GB | 1.46 GB | 0.35 GB |

To move, everything the live pages use: 4.86 + 2.41 + 1.46 = **8.73 GB**,
inside the 10 GB free. Without the shared library (its repository stays
public): 7.27 GB. Everything on the releases: 11.9 GB, about 0.04 USD a month
above the free amount.

- Largest file a live page plays: the course's `How_Computer_Memory_Works.mp4`,
  619 MB (591 MiB), in draft deck 15 only; above the 512 MB cache limit, so it
  is served from R2 uncached (still free). Two excerpts of it exist; deck 15
  could use them instead. Largest in a released deck: `ff_zoom_master.mp4`, 252 MB.
- The talks' plates (`NN-plate.mp4`) are named at run time, so they count as
  used when the talk's manifest lists them (`generated = true`).
- Built JS carries HTML comments, so a name only in a comment counts as used
  for the talks: their unused list errs on the side of keeping.
- Venue ZIPs linked from the talks index (`videos/venue.json`): none committed
  today; a future one would go to R2 the same way (one ZIP is ~300 MB).

## 3. Design

### Bucket and keys

One bucket, `media`. The key mirrors the GitHub release address:

    https://github.com/<owner>/<repo>/releases/download/<tag>/<file>
    <cdn>/<repo>/<tag>/<file>

e.g. `cern_outreach_talks/videos-2026-11-18-tokyo/globe.mp4`,
`CERN_lessons_on_data_analysis/videos/atoms.mp4`,
`slidev-videos/videos-shared/<file>`. One folder per course or talk, because
each talk has its own release tag. The rule is mechanical, so an old address
maps to the new one without a table (§3.6), and `releaseUrl → cdn` is one
function (`cdnFromRelease`).

A name never changes content. Every object is uploaded with
`Cache-Control: public, max-age=31536000, immutable`, its `Content-Type` from
the extension and its sha256 in the object's metadata. `r2-publish` refuses to
upload other bytes under an existing name: a new encode gets a new name
(`close2.mp4`, as the talks already do). Nothing ever deletes or overwrites.

### One base address, set in one place

- Build time: `VITE_VIDEO_CDN=https://media.<domain>` (or the Worker's address),
  set once per repository as a GitHub Actions variable and passed by the deploy
  workflow to every build. A deck can override it in its headmatter
  (`videos.cdn`, or `false` for none).
- Upload time: `r2_bucket` (and `r2_endpoint`) in the repository's root
  `videos.toml` `[defaults]`, or `R2_BUCKET`/`R2_ENDPOINT`; `cdn_base` in the same
  file records the public address for people and scripts.

### The order players try

`components/video-dust/sources.js` (`clipChain`) and the stage's
`plateRemotes`, the same rule:

1. the CDN copy of the talk's release: `<cdn>/<repo>/<tag>/<file>`
2. the talk's GitHub release, while the repository is public
   (`videos.github: false` or `VITE_VIDEO_GITHUB=0` drops it once private, so
   no request waits on a 404)
3. the same two for the shared library
4. the local copy (`public/videos/`)

In dev, and in a build with `VITE_VIDEOS_LOCAL_FIRST=1`, the local copy comes
first. Without `VITE_VIDEO_CDN` the chain is what it was. The player walks the
chain on a `NETWORK_NO_SOURCE` error, as before.

### Offline from the laptop

Unchanged: `pnpm venue` / a `--keep-videos` build copies the clips into the
build and sets `VITE_VIDEOS_LOCAL_FIRST=1`, so the local file is first and no
network is touched. Getting the files onto the laptop: `videos:pull` (from the
release while public) or, once private, `aws s3 sync`/`rclone` from the bucket
with a read-only token. A `r2-pull` command is not built yet (open item).

### CORS for the 3D scenes

A video from another origin can be shown, but its frames can only be read
(WebGL texture, the dust's `stripFrame`, stills) if it was fetched with CORS.
GitHub's release sends no `Access-Control-Allow-Origin`, so the player could
never read release frames (`bus.js` returns null for them). On the CDN:

- the bucket's CORS policy allows `GET`, `HEAD`, the `Range` header, from
  `https://mindaugassarpis.github.io` and the local dev/preview origins
  (`what-you-do.md` has the JSON);
- the player sets `crossorigin="anonymous"` only while the source is the CDN
  (`isCdnUrl`); with it on a GitHub source the load would fail.

A response cached for one origin must not be served to another without its
CORS header; whether R2's custom domain varies the cache on `Origin` is **not
confirmed**, so the test in §6 requests one file from two origins.

### Old pinned talks

Delivered talks pin engines from v0.3.3 to rc.8, none of which knows
`VITE_VIDEO_CDN`. Each builds its release address from the same template
literal, `` `https://github.com/${repo}/releases/download/${tag}` `` (the
player's `dl()`, the stage's `plateRelease`; 1–3 copies per built talk, checked
on all 14 live pages). `rewrite-release-urls.mjs` swaps that template in the
built JS for `<cdn>/<repo name>/<tag>`, for the repositories named with
`--repos` (others keep GitHub). In `deploy.yml` of the talks repo, one step
after `pnpm build`:

```yaml
- name: Videos from the CDN (any engine)
  if: vars.VIDEO_CDN != ''
  run: node scripts/rewrite-release-urls.mjs "site/${TALK}" --cdn "${{ vars.VIDEO_CDN }}" --repos MindaugasSarpis/cern_outreach_talks
```

No engine change and no pin bump. The site cache key already contains
`deploy.yml`, so the edit rebuilds every talk once. Tried on OpenData (v0.8.1):
§6.

The course's player has its address as a fixed string, so it needs its own
small change (§4).

### Going back

- Unset `VIDEO_CDN` (talks) or `VITE_VIDEO_CDN` (course, decks) and rebuild:
  the decks play from the releases again, as long as the repositories are
  public. The release files are never deleted, so this stays possible.
- If the repositories were made private: make them public again first, or
  keep R2.
- The bucket's contents are a copy; deleting the bucket loses nothing that is
  not on the releases.
- With an own domain, the address can point to another host later without a
  rebuild.

## 4. The tool

`slidev-videos r2-publish` and `r2-check` (README, "R2 target"):

- S3 API with boto3 (`pip install 'slidev-videos[r2]'`); endpoint and bucket
  from `videos.toml` or the environment.
- Credentials only from `R2_ACCESS_KEY_ID`/`R2_SECRET_ACCESS_KEY` or a file
  outside the repository (`R2_CREDENTIALS_FILE`, default
  `~/.config/slidev-videos/r2.env`); a file anyone else can read, or one inside
  a git work tree, is refused. The secret is never printed.
- Dry run unless `--yes`; `--only NAME…`; `--from-release` takes the bytes from
  the GitHub release (most local video folders are empty) and checks them
  against the release's sha256 digest before upload.
- sha256 per file; same name with other bytes is refused; nothing is deleted.
- `r2-check [--json]`: per manifest name, same / different / missing on R2, and
  objects under the prefix the manifest does not list. Exit 1 when missing or
  different.
- Tests: `tests/test_r2.py`, 29 tests against moto's local S3 server (a real
  HTTP endpoint). CI installs `.[r2,test]`.

### The course

The course has its own `scripts/videos.py`, but its manifest has the format the
CLI reads. A 9-line `videos.toml` at the course root is enough for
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
r2_bucket   = "media"
```

What the course also needs (its repository; not changed here):

1. `lectures/content/components/VideoPlayer.vue`: `REMOTE_BASE` is a fixed
   string. Read `import.meta.env.VITE_VIDEO_CDN` and try
   `<cdn>/CERN_lessons_on_data_analysis/videos/<src>` first, the release
   second; `crossorigin="anonymous"` for the CDN source. About 10 lines.
2. `.github/workflows/qa.yml`: pass `VITE_VIDEO_CDN: ${{ vars.VIDEO_CDN }}` to the build.
3. The /ataskaita/ page (`scripts/gen-review.mjs`) links the PDFs on the
   `ataskaita-2026-10-30` release: link `<cdn>/CERN_lessons_on_data_analysis/ataskaita-2026-10-30/<file>`
   when the variable is set, and publish them with
   `r2-publish --from-release` from a copy of the same `videos.toml` with
   `release_tag = "ataskaita-2026-10-30"` (or `--only` on a manifest that lists them).

## 5. Physics path: where to host

The site is a MyST build (`pnpm path build` → `_src/_build/html`), already run
and checked in GitHub Actions (`check.yml`, with `BASE_URL=/ppp`); its files
are small. **Recommendation: GitHub Pages**, if the owner takes GitHub Pro for
the other two repositories anyway. Pro allows Pages from a private repository,
the site stays public, the build stays where it is checked, and the deploy is
two more steps in `check.yml` on `main` (`actions/upload-pages-artifact` of
`_src/_build/html`, `actions/deploy-pages`, `pages: write` and `id-token: write`
permissions, Pages source "GitHub Actions"), with no other account or secret.
Address: `https://mindaugassarpis.github.io/particle_physics_path/`, so
`BASE_URL=/particle_physics_path` (not `/ppp`). Cloudflare Pages is the better
choice only without Pro: it needs either the Git integration (private repos on
Free not stated outright; its builder needs Node 22 and pnpm 10, 20-minute
limit, `BASE_URL` empty because the site is at the root of
`<project>.pages.dev`) or, better, a direct upload from the same Actions job
(`wrangler pages deploy _src/_build/html --project-name …`) with a Cloudflare
token limited to Pages edit (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` as
repository secrets). Either host: 25 MiB per file on Cloudflare and 1 GB per
site on GitHub are both far above what the site holds; videos, if it ever has
any, go to the same R2 bucket.

## 6. Tests

### Done here (local stand-ins, nothing real)

- Player: `test/sources.test.mjs` (5), `test/rewrite-release-urls.test.mjs` (2),
  stage `fallback.test.mjs` (+1, wiring tests updated); `pnpm test` 61 pass,
  `pnpm stage:test` 566 pass. CI on the branch (run 51205361353): all five
  jobs green, WebKit included.
- CLI: `python -m pytest tests -q`: 288 passed, 7 skipped.
- Old pinned talk, 23 Dec 2026: OpenData rebuilt from `main` of the talks repo
  on its v0.8.1 pin (`pnpm build`, unchanged), then `rewrite-release-urls.mjs
  --cdn http://127.0.0.1:8788 --repos MindaugasSarpis/cern_outreach_talks`
  (1 template, the bundle still parses). Served beside a local range-capable
  stand-in CDN holding the talk's two release files. In Chromium:
  - slide 3, the talk's own `cern_footage_2022_013_001_1080p_lhc.mp4`: played
    from `http://127.0.0.1:8788/cern_outreach_talks/videos-2026-10-00-opendata/…`
    (readyState 4, 1920 wide; range requests `bytes=0-` and `bytes=9437184-`);
  - slide 2, the shared library's `cern_overview_short.mp4`: the old player
    asks the talk's own folder first, got a 404 from the CDN, and played it from
    GitHub's `videos-shared` release (the old engine's order, unchanged);
  - `lhcb.mp4` (later slide) was not reached by the test's slide range.
  So with only the talk's own files on R2, an old deck costs one 404 per shared
  clip before it plays; uploading the shared library too removes that.

### Before anything moves (Home, after the owner's steps)

1. `r2-check` for one lecture (L01) and one talk (Tokyo): reads the bucket.
2. `r2-publish --from-release` dry run, then `--yes`, for those two only.
3. From outside, per file: `curl -sI <cdn>/<key>` → 200, `Content-Type:
   video/mp4`, `Cache-Control: … immutable`; `curl -s -r 0-1023 -o /dev/null
   -w '%{http_code}'` → 206; with `-H 'Origin: https://mindaugassarpis.github.io'`
   → `Access-Control-Allow-Origin` present; the same from a second origin.
4. Build L01 with `VITE_VIDEO_CDN` and Tokyo with the rewrite step on a test
   branch (not deployed to the live site; preview locally or on a branch
   preview); Chromium plays every clip from the CDN (`currentSrc`), seeking
   works, the dust/stills read frames on the CDN source. The owner opens the
   two once on the MacBook in Safari.
5. Only then: the rest, the live deploys, and later the switch to private.
