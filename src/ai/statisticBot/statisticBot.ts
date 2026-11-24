import { cardToIndex, indexToString } from "./cardIndex";
import { estimateEquity, MaxOpponents } from "./equity";
import { StatisticBotConfig } from "./statisticBotConfig";

/**
 * StatisticBot: decides by estimating the chance of winning the hand
 * and comparing it with the price of calling.
 *
 * Work in progress: for now it only logs its equity, then checks, or folds when checking is not possible.
 */
export function statisticAction(state: State): Action {
    const hand = state.hand.map(cardToIndex);
    const board = state.board.map(cardToIndex);

    // on our turn there is always at least one opponent, outside 1..9 the page reading went wrong
    const opponents = Math.min(Math.max(state.opponents, 1), MaxOpponents);
    if (opponents !== state.opponents)
        console.warn(`StatisticBot: read ${state.opponents} opponents from the page, using ${opponents}`);

    const startMs = performance.now();
    const result = estimateEquity(hand, board, opponents, StatisticBotConfig.equitySamples);
    const elapsedMs = performance.now() - startMs;

    console.log("StatisticBot equity", {
        hand: hand.map(indexToString).join(" "),
        board: board.map(indexToString).join(" "),
        opponents,
        equity: (result.equity * 100).toFixed(1) + "%",
        win: (result.win * 100).toFixed(1) + "%",
        tie: (result.tie * 100).toFixed(1) + "%",
        samples: result.samples,
        ms: Math.round(elapsedMs),
    });

    return { type: "check_or_fold" };
}
