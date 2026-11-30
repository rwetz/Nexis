---
type: subsystem
description: Preferences storage and cross-window sync, writePref, onPreferencesChange, and the events that keep windows consistent.
---

# Settings & cross-window sync (`src/modules/settings/`)

Preferences persist through `platform/storage.ts`, which owns each webview's `LazyStore` handle and mutation queue. The Settings window is a **separate webview process**, so persistence alone doesn't propagate changes: sync is event-driven.

## The one rule

Every user-facing preference write goes through `writePref(key, value)` (`store.ts`), which queues the complete `set` → `save` → `nexis://prefs-changed` transaction through `platform/persistence.ts`. This keeps durable values and notifications in the same order and recovers the queue after a rejected write. A setter that writes the store directly persists fine but silently breaks live sync: invisible in single-window testing (AGENTS.md pitfall #2; enforced by `pitfall-guards.test.ts`).

## Read/subscribe surface

- `loadPreferences()`: one-shot read of all prefs into a `Preferences` object
- `onPreferencesChange(cb)`: the subscription seam. Dual-source by design: `store.onChange` catches same-process writes immediately; the `nexis://prefs-changed` listener catches cross-window writes. It maps raw store keys → `Preferences` field names via an explicit map: **a new pref key must be added to that map** or cross-window updates for it are dropped silently.
- `preferences.ts:usePreferencesStore`, the Zustand store components read; hydrates via `loadPreferences` and stays current via the subscription. `readBgFastPath()` exists for pre-hydration paint.
- **`appZoom` is runtime-only state in that store**, not a preference: the zoom this window applies, i.e. `zoomLevel`, or `autoZoomFor(screen.width)` when `zoomAuto` is on. Per window because windows can sit on different monitors; `refitZoom()` re-fits it and `useZoom` calls that on DPI change, resize and focus. Anything that sizes itself to the app zoom reads `appZoom`, never `zoomLevel`, or it ignores fit-to-screen.

## Adding a new preference: checklist

1. `KEY_*` constant + field on `Preferences` + default, in `store.ts`
2. Setter that calls `writePref` (never raw `store.set`)
3. Entry in the `onPreferencesChange` key map
4. Wire into `usePreferencesStore` state

See [[prefs-propagation]] for the end-to-end flow.

## Binding a control to a preference

- **Sliders use `PrefSlider`** (`src/settings/components/PrefSlider.tsx`), never `<Slider value={[pref]} onValueChange={setPref}>`. Every setter is a full `writePref` transaction (disk save + broadcast), and the store only changes when its echo arrives, so a slider bound straight to the store writes on every pointer move, queues the writes, and trails the pointer: the UI zoom slider shipped that way. `PrefSlider` keeps a local draft for the thumb, throttles live writes (one in flight, newest wins), always writes on release, and hands the thumb back to the store once nothing is pending. Pass `live={false}` when applying the value is itself expensive (UI zoom refits every terminal): the thumb still follows the pointer, but nothing is written until release.
- Toggles and pickers are fine bound directly: one click is one write.

## Settings search

`src/settings/settingsIndex.ts` is the index the dialog's search lists individual settings from (`searchSettings`). Each entry names the tab and a `data-setting-id` anchor; the dialog switches tab, waits a few frames for the anchor, scrolls it to centre and sets `data-search-flash` (styled in `globals.css`). `SettingRow` derives its anchor from a string title via `settingAnchorId`, so a new row only needs an index entry; markup titles and non-row controls set the attribute themselves. A control that only exists in some modes gets a `fallback` anchor. **When you add or rename a setting, add or fix its index entry:** `settingsIndex.test.tsx` renders every indexed tab and fails on an entry with no anchor. The coarser tab-level `keywords` in `SettingsDialog.tsx` still filter the page list.

## Not in the prefs store

- **API keys** → OS keychain (`secrets_*`, `ai/lib/keyring.ts`); change signal is `nexis://ai-keys-changed` via `emitKeysChanged()`
- Other cross-window signals follow the same pattern: `nexis://custom-themes-changed`, `nexis://code-snippets-changed`, `nexis://ai-agents-changed`, `nexis://ai-snippets-changed`
- `settingsDialogStore.ts`: ephemeral dialog UI state, not persisted

## Related

[[prefs-propagation]] · [[ipc-surface]] · AGENTS.md pitfall #2
