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

## Straights with exactly 5 distinct values are not found

Commit: "Fix ifThenElse crashes on straights and board flushes"

In `src/ai/aiUtils.ts`, `simpleFindFirstStraightOnSortedCards` loops with `i < sorted.length - 5`,
off by one: with exactly 5 distinct values (after removing duplicates) the loop never runs.
This is common, e.g. a straight on the turn with a pair (`5c 6d 7h 8s 9c 9d`) or broadway with
two pairs (`Tc Jd Qh Ks Ac Ad Kd`). `findBestStraight` returns null and `straightAction` crashes
reading `myStraight.min`, so the bot checks or folds its straight. Fixed with `<=`.

## Crash when the whole flush is on the board

Same commit as above.

In `src/ai/ifThenElse/flushAction.ts`, when the board has 5 cards of a suit and the hand has none
(e.g. `Jc Ks` on `6d Ad Kd 3d 7d`), PokerNow still says "flush" but `getFirstOfSuit` returns null
and reading `myFlushCard.value` crashes. Now it plays `weakHandAction`, since any opponent with a
card of the suit above the board's lowest beats us. That choice is a judgment call, worth discussing.

Both were found with the offline simulator (`npm run simulate`) and have regression tests in
`src/ai/ifThenElse/ifThenElseAi.test.ts`.
