---
type: runbook
description: Cutting a tagged release, the four version files that must move together, the CHANGELOG rename, and what the tag push actually triggers.
---

# Cutting a release

A release is one commit that bumps the version and renames the CHANGELOG's `[Unreleased]` heading, plus an annotated tag. Pushing the tag is what builds and publishes: nothing else does.

## Before anything else

Run the **pre-push checklist in AGENTS.md** in full. A release tag that fails CI has already published a broken build by the time you find out, because `.github/workflows/release.yml` fires on the tag, not on a green check.

## 1. Version: four files, one number

The version lives in four places and they must never disagree:

- `package.json` → `"version"`
- `src-tauri/Cargo.toml` → `[package] version`
- `src-tauri/Cargo.lock` → the `name = "nexis"` package entry (**easy to miss**; `cargo build` would rewrite it, but a release commit that leaves it stale makes the lockfile dirty in CI)
- `src-tauri/tauri.conf.json` → `"version"` (this is the one that reaches the installer and the About dialog)

SemVer, pre-1.0 conventions per the CHANGELOG's own header. A release carrying any user-facing feature or behaviour change is a minor bump.

## 2. CHANGELOG: rename, don't move

Insert the new heading **below** the `[Unreleased]` heading and leave `[Unreleased]` in place and empty:

```markdown
## [Unreleased]

## [1.24.0] - 2026-08-18
```

Everything that was under `[Unreleased]` now belongs to the new version by position. There are no link definitions at the bottom of the file to maintain.

## 3. Sweep for stale `[Unreleased]` pointers

This is the step that gets skipped. `ROADMAP.md` and the vault both cite shipped work as "see CHANGELOG `[Unreleased]`": those citations silently start pointing at the *next* release's empty section the moment you do step 2. Grep and repoint them at the version that actually carried the work:

```sh
grep -rn 'CHANGELOG `\[Unreleased\]`\|`\[Unreleased\]` CHANGELOG' ROADMAP.md docs/
```

Also prune `ROADMAP.md` of anything this release landed: it tracks only what's planned, never what shipped (see [[Home]] and the record-keeping rule in AGENTS.md).

## 4. Commit and tag

```sh
git commit -m "release: v1.24.0: <short theme>"
git tag -a v1.24.0 -m "v1.24.0: <short theme>"   # annotated, `v` prefix
git push origin main v1.24.0                       # name the tag; never --follow-tags
```

**Push the tag by name, never with `--follow-tags`.** `--follow-tags` pushes *every* local annotated tag that points into the pushed history, and this repository's history carries other projects' tags: Atlas was merged in with its own `v0.3.0`. Any `v*` tag reaching GitHub starts `release.yml`, so v1.33.0's `--follow-tags` push also published `v0.3.0` and queued a bogus "Release v0.3.0" build that had to be cancelled and the tag deleted remote-side. Before tagging, `git ls-remote --tags origin` against `git tag` shows which local tags were never pushed; leave them local.

The subject line's theme is reused as the tag subject and reads as the release title. The commit body is a few prose paragraphs describing the release as a whole, not a changelog copy, which the release notes already link to.

## What the tag triggers

`.github/workflows/release.yml` runs on `push: tags: v*`. It builds Windows x64, Linux amd64/arm64, and macOS Intel/Apple Silicon artifacts, runs the loose **150 MB Windows binary-size tripwire** (a regression guard, not a budget; raised from 40 MB in v1.27.0 for the bundled ONNX Runtime; see ROADMAP's non-negotiables), and creates the GitHub release. Concurrency is one release build at a time, and it does **not** cancel in progress, so a mistaken tag can't be fixed by racing a second one. Delete the tag remote-side and re-push instead.

The macOS matrix uses `macos-15-intel` for `x86_64-apple-darwin` and `macos-15` for `aarch64-apple-darwin`, producing one DMG per architecture. Without Apple credentials, both DMGs receive Tauri's ad-hoc signature. That keeps Apple Silicon from rejecting the download as damaged, but users may still have to approve the app in Privacy & Security.

For normal Gatekeeper distribution, configure all six repository Actions secrets before cutting the tag:

- `APPLE_CERTIFICATE`: base64-encoded Developer ID Application `.p12`
- `APPLE_CERTIFICATE_PASSWORD`: export password for that `.p12`
- `KEYCHAIN_PASSWORD`: temporary CI keychain password
- `APPLE_ID`: Apple account email
- `APPLE_PASSWORD`: app-specific password
- `APPLE_TEAM_ID`: Apple Developer team ID

When `APPLE_CERTIFICATE` exists, the workflow deliberately refuses a partial setup. It imports the Developer ID identity and requires the notarization credentials, allowing Tauri to sign, notarize, and staple each DMG instead of quietly publishing a signed but unnotarized build.
