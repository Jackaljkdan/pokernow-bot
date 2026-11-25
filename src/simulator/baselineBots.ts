/**
 * Trivial bots for the simulator only, useful as yardsticks: any decent bot must beat them.
 */

export function alwaysCallAction(state: State): Action {
    return { type: "call" };
}

export function checkFoldAction(state: State): Action {
    return { type: "check_or_fold" };
}

const raiseAmounts: RaiseAmount[] = ["min", "1/2_pot", "pot", "all_in"];

/**
 * Check/fold, call or raise with equal probability, rarely all-in
 */
export function randomAction(state: State): Action {
    const roll = Math.random();

    if (roll < 1 / 3)
        return { type: "check_or_fold" };
    if (roll < 2 / 3)
        return { type: "call" };

    return {
        type: "raise",
        raiseAmount: raiseAmounts[Math.min(Math.floor(Math.random() * 3.1), 3)],
    };
}
