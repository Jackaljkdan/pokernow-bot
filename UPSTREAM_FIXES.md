# Fixes to report upstream

Bugs found in the original code (https://github.com/Jackaljkdan/pokernow-bot) and fixed in this fork.
Each entry names the fix commit, find it with `git log --grep "<commit title>"`.

## PokerNow moved to pokernow.com

Commit: "Target pokernow.com domain"

`pokernow.club` now permanently redirects to `pokernow.com`, but the manifest only matched
`https://www.pokernow.club/*`. Chrome never injected the content script, so the bot did nothing
and the popup status stayed blank.

## Kill bot does not always stop the bot

Commit: "Fix bot loop not stopping after acting"

In `src/main.ts`, after the bot performs an action the next loop iteration is scheduled with
`performAction(action, () => setTimeout(botLoop, timeoutMs))`, without storing the timer in
`botLoopTimeout`. So:
* "kill bot" pressed within ~0.5s after the bot acted clears a stale timer, the loop keeps going
  and the popup status flips back to "playing";
* "start bot" pressed in the same window starts a second loop alongside the first one, so the
  bot can act twice per turn.

## Bot loop dies silently on page reading errors

Commit: "Keep bot loop alive on game state errors"

In `src/main.ts` only `getAction` is inside a `try`. If `getState()` or `performAction()` throws
(e.g. PokerNow changes its HTML and a card or button is not found), the exception escapes the
`setTimeout` callback, no next iteration is scheduled and the bot stops playing, while the popup
still reports "playing". Now the bot logs the error, checks or folds, and keeps looping.
