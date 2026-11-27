import { cardToIndex, indexToString } from "./cardIndex";
import { decide } from "./decision";
import { estimateEquity, MaxOpponents } from "./equity";
import { MonteClaudioConfig } from "./monteClaudioConfig";
import { PreflopPhase } from "../../state";

/**
 * MonteClaudio: estimates its chance of winning against the opponents still in the hand
 * (Monte Carlo equity), then bets, calls or folds comparing it with the pot odds.
 * The playing style is tuned in monteClaudioConfig.ts.
 */
export function monteClaudioAction(state: State): Action {
    const hand = state.hand.map(cardToIndex);
    const board = state.board.map(cardToIndex);

    // on our turn there is always at least one opponent, outside 1..9 the page reading went wrong
    const opponents = Math.min(Math.max(state.opponents, 1), MaxOpponents);
    if (opponents !== state.opponents)
        console.warn(`MonteClaudio: read ${state.opponents} opponents from the page, using ${opponents}`);

    // preflop most players fold, so equity against all of them would undervalue every hand
    const preflop = state.phase.code === PreflopPhase.code;
    const equityOpponents = preflop ? Math.min(opponents, MonteClaudioConfig.preflopEquityOpponents) : opponents;

    const startMs = performance.now();
    const result = estimateEquity(hand, board, equityOpponents, MonteClaudioConfig.equitySamples);
    const elapsedMs = performance.now() - startMs;

    const decision = decide({
        equity: result.equity,
        toCall: state.toCall,
        pot: state.pot,
        opponents: equityOpponents,
        blindToCall: preflop ? state.bigBlind : 0,
    });

    console.log("MonteClaudio " + decision.reason, {
        hand: hand.map(indexToString).join(" "),
        board: board.map(indexToString).join(" "),
        opponents,
        equityOpponents,
        equity: (result.equity * 100).toFixed(1) + "%",
        toCall: state.toCall,
        pot: state.pot,
        stack: state.stack,
        ms: Math.round(elapsedMs),
    });

    return decision.action;
}
