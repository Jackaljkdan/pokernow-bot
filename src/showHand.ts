/**
 * Decides when the bot clicks PokerNow's "show your hand" button.
 *
 * The button only matters in hands nobody would otherwise see (won uncontested, folded), the most
 * revealing ones, so showing them every time lets players read the bot. Instead it shows a random
 * fraction of them: no pattern for players to learn.
 */

export const DefaultShowHandPercent = 5;

// per tab and survives page refreshes, like the selected bot
const storageKey = "pokernowBot.showHandPercent";

export function clampShowHandPercent(percent: number) {
    if (!Number.isFinite(percent))
        return DefaultShowHandPercent;

    return Math.min(100, Math.max(0, Math.round(percent)));
}

export function loadShowHandPercent(): number {
    try {
        const stored = sessionStorage.getItem(storageKey);
        if (stored !== null)
            return clampShowHandPercent(Number(stored));
    }
    catch (err) {
        console.warn("can't read show hand chance from session storage", err);
    }

    return DefaultShowHandPercent;
}

export function saveShowHandPercent(percent: number) {
    try {
        sessionStorage.setItem(storageKey, String(clampShowHandPercent(percent)));
    }
    catch (err) {
        console.warn("can't save show hand chance to session storage", err);
    }
}

/**
 * Rolls once per appearance of the button, not once per bot loop tick: the loop runs every
 * 500 ms while the button stays up for seconds, so a roll per tick would show almost every hand.
 */
export class ShowHandDecider {
    private buttonWasVisible = false;
    private showThisHand = false;

    constructor(private readonly random: () => number = Math.random) {
    }

    /**
     * Call every loop tick. Returns whether to click the button now.
     */
    shouldClick(buttonVisible: boolean, percent: number): boolean {
        if (!buttonVisible) {
            this.buttonWasVisible = false;
            return false;
        }

        if (!this.buttonWasVisible) {
            this.buttonWasVisible = true;
            this.showThisHand = this.random() * 100 < clampShowHandPercent(percent);
        }

        return this.showThisHand;
    }
}
