import { PreflopPhase } from "../state";
import { findBestGapStraight, getPairs, isOneCardFlushPossible, isOneCardStraightPossible, isOpenEndedStraightPresent } from "./aiUtils";
import { ifThenElseAction } from "./ifThenElse/ifThenElseAi";
import { statisticAction } from "./statisticBot/statisticBot";

export const botActions: Record<BotId, (state: State) => Action> = {
    ifThenElse: ifThenElseAction,
    statistic: statisticAction,
};

export function getAction(state: State, botId: BotId): Action {
    if (state.phase.code > PreflopPhase.code) {
        console.log("stats", {
            flushDraw: isOneCardFlushPossible(state.handPlusBoard),
            openStraight: isOpenEndedStraightPresent(state.handPlusBoard),
            oneCardFlush: isOneCardFlushPossible(state.board),
            oneCardStraight: isOneCardStraightPossible(state.board),
            bestGapStraight: findBestGapStraight(state.board),
            boardPairs: getPairs(state.board),
        });
    }

    return botActions[botId](state);
}
