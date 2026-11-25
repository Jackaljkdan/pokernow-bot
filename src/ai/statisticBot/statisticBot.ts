import { cardToIndex, indexToString } from "./cardIndex";
import { decide } from "./decision";
import { estimateEquity, MaxOpponents } from "./equity";
import { StatisticBotConfig } from "./statisticBotConfig";

/**
 * StatisticBot: estimates its chance of winning against the opponents still in the hand
 * (Monte Carlo equity), then bets, calls or folds comparing it with the pot odds.
 * The playing style is tuned in statisticBotConfig.ts.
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

    const decision = decide({
        equity: result.equity,
        toCall: state.toCall,
        pot: state.pot,
        opponents,
    });

    console.log("StatisticBot " + decision.reason, {
        hand: hand.map(indexToString).join(" "),
        board: board.map(indexToString).join(" "),
        opponents,
        equity: (result.equity * 100).toFixed(1) + "%",
        toCall: state.toCall,
        pot: state.pot,
        stack: state.stack,
        ms: Math.round(elapsedMs),
    });

    return decision.action;
}
