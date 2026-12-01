# Swipe Scrubber - Chat Housekeeping
Cleans up unneeded swipes - a Lumiverse extention inspired by Avilnetro's indispensable ['All But This Swipe' SillyTavern Extension](https://github.com/Avilnetro/all-but-this-swipe). 


## Attribution and Disclaimer

**Swipe Scrubber – Thanatos Edition** is an independently maintained, modified version of [SwipeScrubber by Targren](https://codeberg.org/targren/SwipeScrubber). All credit for the original extension and its foundational work belongs to Targren.

This project adds custom functionality and compatibility fixes for Lumiverse. It is not an official upstream release, and the modifications are maintained by Thanatos. Please direct issues specific to this edition to this repository.

The original MIT license and copyright notice are preserved in [LICENSE.md](LICENSE.md).

<div style="text-align: center; border: 1px solid #f39c12; padding: 12px; background: #fff3cd; color: black;">
<strong>⚠️ Warning:</strong> 
<p>
This is <strong>BETA</strong>, in-testing software. For the love of all that's good and right, backup your chats before testing it. (The fastest way in Lumiverse is to "Fork" your chat from the last message).
</p>
</div>

Using the extension is straightforward. It adds a button right into the character messages' Action Bars. Push the button and any swipes other than the current message will be removed. 

<img src="https://i.imgur.com/n7ul9nz.png">



## New Settings

_Settings are located in the "Settings"->"Extensions" sidebar_

- "Enable 'Scrub All'" - Control whether the "Scrub Unused Swipes (all msg)" option appears in the "Extras" menu
- "Enable 'Scrub Reasoning'" - Control whether the "Remove Think Blocks (all msg)" option appears in the "Extras" menu
- "Enable 'Auto-Scrubbing' - (Requires "Generation" permission) Automatically scrub past messages at an interval
   * "Auto-Scrub Delay" - How often to auto-scrub (every _N_ messages)
   * "Auto-Scrub Buffer" - When autoscrubbing, *DON'T* scrub the past _N_ character messages. 
   * "Quiet Mode" - Suppress success messages when autoscrubbing - only show warnings/errors
   * "Include Reason Scrubber" - When autoscrubbing, remove Think blocks as well as unused swipes


## Local build: Historical SimTracker cleanup (v1.0.6)

This user-modified build adds an opt-in **Historical Tracker Cleanup** section under
**Settings → Extensions → Swipe Scrubber**. The original swipe scrubber remains available.

- **Enable SimTracker cleanup:** off by default, to protect existing chats.
- **Retain latest tracker-bearing messages:** 5 by default; configurable from 1 to 15.
- **Automatically clean after normal generations:** off by default and independent of
  the existing swipe autoscrub interval; requires the existing `generation` permission.
- **Preview cleanup:** scans the current chat and reports what would be removed without writing.
- **Clean older trackers...:** previews, asks for confirmation, and updates stored messages.

The cleanup removes only complete `<tracker type="sim">...</tracker>` blocks in older
**assistant** messages, from both active content and inactive swipe alternatives.
It does not touch user messages, normal dialogue, or unrelated tags. It **does** permanently
alter stored history, so export/fork the chat before applying it. The most recent five
tracker-bearing assistant messages remain unchanged, even in a very long chat.

Note: because it edits stored messages, this should reduce tracker text in later
LumiBooks chapter-generation requests. It cannot retroactively reduce already-saved
chapter summaries; regenerate the chapters after cleanup if desired.

This build also removes duplicate auto-swipe-cleanup execution and prevents automatic
reasoning scrubbing when that option is disabled. No new permissions are requested.

### Building

`dist/backend.js` and `dist/frontend.js` are already included in this ZIP.
To rebuild on a machine with Bun:

```sh
bun build ./src/backend.ts ./src/frontend.ts --outdir dist --target browser
```

Or with Node and TypeScript installed:

```sh
node scripts/build.cjs
node tests/tracker_cleanup.test.cjs
node tests/backend_smoke.test.cjs
node tests/frontend_uuid.test.cjs
node tests/automatic_cleanup.test.cjs
```

This is an independently modified copy of SwipeScrubber, not an official upstream release.

### Compatibility update (v1.0.5)

Frontend request IDs now use Lumiverse `ctx.uuid.v4()` rather than the forbidden `crypto.randomUUID()` API. This prevents startup rejection on modern Lumiverse and supports HTTP/LAN connections. The extension requires a host version exposing `frontend-uuid-v1`. The tracker-cleanup behavior and configuration have not changed.

### Automatic cleanup reliability (v1.0.6)

Repeated frontend startups no longer accumulate generation listeners. Overlapping automatic cleanup requests for a chat are skipped, not reported as failures. Genuine exceptions are logged even with debug mode disabled. Existing manual cleanup and retention settings are unchanged. Restart the Lumiverse backend after upgrading to clear any listeners left by the old version.
