import { getAvailableFlushValues, getFirstOfSuit, getHighestSuitCount } from "../aiUtils";
import { bestHandAction, riskyHandAction, strongHandAction, weakHandAction } from "./handActions";

export function flushAction(state: State): Action {
    const mostSuitCards = getHighestSuitCount(state.board);

    if (mostSuitCards.length === 3) {
        console.log("flush state", {
            mostSuitCards,
        });
        
        return bestHandAction(state);
    }

    const availableFlushValues = getAvailableFlushValues(mostSuitCards);
    const myFlushCard = getFirstOfSuit(state.hand, mostSuitCards[0].suit);

    // the whole flush is on the board: we are playing the board,
    // any opponent with a card of the suit above the board's lowest beats us
    if (myFlushCard === null) {
        console.log("flush state: playing the board flush", {
            mostSuitCards,
        });

        return weakHandAction(state);
    }

    const index = availableFlushValues.indexOf(myFlushCard.value.code);

    console.log("flush state", {
        mostSuitCards,
        availableFlushValues,
        myFlushCard,
        index,
    });

    if (index === availableFlushValues.length - 1)
        return bestHandAction(state);

    if (index === availableFlushValues.length - 2)
        return strongHandAction(state);

    if (index > 4)
        return riskyHandAction(state);

    return weakHandAction(state);
}
