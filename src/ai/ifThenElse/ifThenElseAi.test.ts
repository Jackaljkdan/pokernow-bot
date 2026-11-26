import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPhaseFromBoardLength } from "../../state";
import { getHandRank } from "../../simulator/engine";
import { findBestStraight } from "../aiUtils";
import { cardsFromString, indexToCard } from "../monteClaudio/cardIndex";
import { ifThenElseAction } from "./ifThenElseAi";

/**
 * A State like the page would give, from cards written like "As Kd"
 */
function makeState(hand: string, board: string): State {
    const holeIndexes = cardsFromString(hand);
    const boardIndexes = cardsFromString(board);
    const handCards = holeIndexes.map(indexToCard);
    const boardCards = boardIndexes.map(indexToCard);

    return {
        phase: getPhaseFromBoardLength(boardCards.length),
        handRank: getHandRank(holeIndexes, boardIndexes),
        hand: handCards,
        board: boardCards,
        handPlusBoard: [...handCards, ...boardCards],
        bigBlind: 20,
        stack: 1960,
        pot: 130,
        prevPhasePot: 130,
        toCall: 0,
        opponents: 1,
    };
}

function cards(text: string) {
    return cardsFromString(text).map(indexToCard);
}

describe("findBestStraight", () => {
    it.each([
        ["3d 4h 5s Ac 2c 3h", 1],     // wheel with a paired three
        ["5c 6d 7h 8s 9c 9d", 5],     // turn with a pair
        ["5c 6d 7h 8s 9c", 5],        // exactly five cards
        ["Tc Jd Qh Ks Ac Ad Kd", 10], // broadway with two pairs
    ])("finds the straight in %s", (text, lowestCode) => {
        const straight = findBestStraight(cards(text));
        expect(straight).not.toBeNull();
        expect(straight!.count).toBeGreaterThanOrEqual(5);
        expect(straight!.min.value.code).toBe(lowestCode);
    });
});

describe("ifThenElseAction", () => {
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    it.each([
        ["Jc Ks", "6d Ad Kd 3d 7d"],  // flush entirely on the board, no card of the suit in hand
        ["2c 3s", "6d Ad Kd 3d 7d"],
        ["3d 4h", "5s Ac 2c 3h"],     // straight with five distinct values
        ["9d 4h", "5s 6c 7c 8h 9h"],
    ])("decides with %s on %s", (hand, board) => {
        const action = ifThenElseAction(makeState(hand, board));
        expect(["check_or_fold", "call", "raise"]).toContain(action.type);
    });
});
