import { cardToIndex } from "../ai/monteClaudio/cardIndex";
import { evaluateHand, getHandCategory, HandCategory } from "../ai/monteClaudio/handEvaluator";
import { AceCode, JackCode, KingCode, QueenCode } from "../cards";
import { isOpenEndedStraightPresent } from "../ai/aiUtils";
import { PreflopPhase, RiverPhase } from "../state";

/**
 * Simple rule based opponents for the simulator, modelling common kinds of human players.
 * Preflop they score their cards with the Chen formula, after the flop they look at what their
 * hole cards made (see HandStrength) and at the size of the bet they face.
 */

export type PlayerStyle = {
    /**
     * Minimum Chen score to enter a pot nobody has raised (call the big blind)
     */
    playScore: number,
    /**
     * Minimum Chen score to raise a pot nobody has raised
     */
    raiseScore: number,
    /**
     * Minimum Chen score to call a raise
     */
    callRaiseScore: number,
    /**
     * Minimum Chen score to re-raise a raise
     */
    reraiseScore: number,
    /**
     * Chance of betting or raising a strong hand instead of just checking or calling
     */
    aggression: number,
    /**
     * Largest bet, as a fraction of the pot before it, called with each kind of hand.
     * Monsters always call.
     */
    callGood: number,
    callWeak: number,
    callDraw: number,
    /**
     * Chance of betting with nothing when nobody has bet, divided by the number of opponents
     */
    bluffFrequency: number,
    /**
     * Size of value bets and raises, monsters bet the pot
     */
    betSize: RaiseAmount,
};

export const PlayerStyles = {
    /**
     * Tight-aggressive: plays few hands (the best 18%), always raising, and bets them hard,
     * folds without a hand. The standard solid player.
     * (Chen score >= 4 is the best 52% of hands, >= 5 43%, >= 7 18%, >= 8 11%, >= 10 4%)
     */
    tag: {
        playScore: 7,
        raiseScore: 7,
        callRaiseScore: 8,
        reraiseScore: 10,
        aggression: 0.75,
        callGood: 1,
        callWeak: 0.4,
        callDraw: 0.5,
        bluffFrequency: 0.1,
        betSize: "1/2_pot",
    },

    /**
     * Loose-passive ("fish"): plays 43% of hands, calls with any pair or draw,
     * rarely bets or raises. The typical casual player.
     */
    fish: {
        playScore: 5,
        raiseScore: 10,
        callRaiseScore: 6,
        reraiseScore: 14,
        aggression: 0.2,
        callGood: 3,
        callWeak: 1,
        callDraw: 1,
        bluffFrequency: 0.03,
        betSize: "1/2_pot",
    },

    /**
     * Loose-aggressive ("maniac"): plays half the hands, raises and bluffs a lot.
     * Punishes players who fold too much.
     */
    maniac: {
        playScore: 4,
        raiseScore: 5,
        callRaiseScore: 4,
        reraiseScore: 8,
        aggression: 0.9,
        callGood: 2,
        callWeak: 1,
        callDraw: 1,
        bluffFrequency: 0.4,
        betSize: "pot",
    },
} satisfies Record<string, PlayerStyle>;

export function styleBot(style: PlayerStyle): (state: State) => Action {
    return state => state.phase.code === PreflopPhase.code ? preflop(state, style) : postflop(state, style);
}

function preflop(state: State, style: PlayerStyle): Action {
    const score = chenScore(state.hand[0], state.hand[1]);
    const raised = state.toCall > state.bigBlind;

    if (!raised) {
        if (score >= style.raiseScore)
            return raise("pot");
        // checks in the big blind, otherwise folds
        return score >= style.playScore ? call() : checkOrFold();
    }

    if (score >= style.reraiseScore)
        return raise("pot");

    return score >= style.callRaiseScore ? call() : checkOrFold();
}

function postflop(state: State, style: PlayerStyle): Action {
    const strength = getHandStrength(state.hand, state.board);
    const roll = Math.random();

    if (state.toCall <= 0) {
        switch (strength) {
            case "monster": return roll < style.aggression ? raise("pot") : checkOrFold();
            case "good": return roll < style.aggression ? raise(style.betSize) : checkOrFold();
            // a semi-bluff now and then
            case "weak":
            case "draw": return roll < style.aggression * 0.3 ? raise(style.betSize) : checkOrFold();
            case "nothing": return roll < style.bluffFrequency / Math.max(state.opponents, 1) ? raise(style.betSize) : checkOrFold();
        }
    }

    const betToPot = state.toCall / Math.max(state.pot - state.toCall, 1);
    const isRiver = state.phase.code === RiverPhase.code;

    switch (strength) {
        case "monster": return roll < style.aggression ? raise("pot") : call();
        case "good": return betToPot <= style.callGood ? call() : checkOrFold();
        case "weak": return betToPot <= style.callWeak ? call() : checkOrFold();
        // nothing left to draw on the river
        case "draw": return !isRiver && betToPot <= style.callDraw ? call() : checkOrFold();
        case "nothing": return roll < style.bluffFrequency * 0.2 ? raise(style.betSize) : checkOrFold();
    }
}

/**
 * What the hole cards add to the board:
 * - monster: two pair made with both hole cards, a set or trips, or better
 * - good: top pair or an overpair
 * - weak: any other pair made with a hole card
 * - draw: four to a flush with a hole card, or an open-ended straight draw the board alone does not have
 * - nothing: none of the above
 */
export type HandStrength = "monster" | "good" | "weak" | "draw" | "nothing";

export function getHandStrength(hole: Card[], board: Card[]): HandStrength {
    const all = [...hole, ...board];
    const handCategory = getHandCategory(evaluateHand(all.map(cardToIndex)));
    const boardCategory = getBoardCategory(board);
    const improvement = handCategory - boardCategory;

    if (improvement >= 2 || (improvement >= 1 && handCategory >= HandCategory.Straight))
        return "monster";
    if (handCategory === HandCategory.TwoPair && boardCategory === HandCategory.HighCard)
        return "monster";

    if (improvement >= 1) {
        const count = (cards: Card[], code: number) => cards.filter(c => c.value.code === code).length;
        const pairCodes = hole
            .map(c => c.value.code)
            .filter(code => count(all, code) >= 2 && count(board, code) < 2);
        const topBoard = Math.max(...board.map(c => c.value.code));

        if (pairCodes.length > 0)
            return Math.max(...pairCodes) >= topBoard ? "good" : "weak";
    }

    return hasDraw(hole, board) ? "draw" : "nothing";
}

/**
 * The category of the board alone, so that a pair on the board is not mistaken for our pair
 */
function getBoardCategory(board: Card[]): HandCategory {
    if (board.length >= 5)
        return getHandCategory(evaluateHand(board.map(cardToIndex)));

    const counts = new Map<number, number>();
    for (const card of board)
        counts.set(card.value.code, (counts.get(card.value.code) ?? 0) + 1);

    const sizes = [...counts.values()].sort((a, b) => b - a);
    if (sizes[0] === 4)
        return HandCategory.FourOfAKind;
    if (sizes[0] === 3)
        return HandCategory.ThreeOfAKind;
    if (sizes[0] === 2)
        return sizes[1] === 2 ? HandCategory.TwoPair : HandCategory.Pair;
    return HandCategory.HighCard;
}

function hasDraw(hole: Card[], board: Card[]): boolean {
    const all = [...hole, ...board];
    const flushDraw = hole.some(h => all.filter(c => c.suit === h.suit).length === 4);
    const straightDraw = isOpenEndedStraightPresent(all) && !isOpenEndedStraightPresent(board);

    return flushDraw || straightDraw;
}

/**
 * Bill Chen's preflop hand score, from -1 (72 offsuit) to 20 (AA):
 * points for the high card, doubled for pairs, +2 suited, minus the gap between the cards,
 * +1 for connected cards both below a queen, halves rounded up.
 */
export function chenScore(a: Card, b: Card): number {
    const high = Math.max(a.value.code, b.value.code);
    const low = Math.min(a.value.code, b.value.code);
    const points = (code: number) => {
        switch (code) {
            case AceCode: return 10;
            case KingCode: return 8;
            case QueenCode: return 7;
            case JackCode: return 6;
            default: return code / 2;
        }
    };

    let score = points(high);

    if (high === low)
        return Math.max(Math.ceil(score * 2), 5);

    if (a.suit === b.suit)
        score += 2;

    const gap = high - low - 1;
    score -= [0, 1, 2, 4][gap] ?? 5;

    if (gap <= 1 && high < QueenCode)
        score += 1;

    return Math.ceil(score);
}

function raise(raiseAmount: RaiseAmount): Action {
    return { type: "raise", raiseAmount };
}

function call(): Action {
    return { type: "call" };
}

function checkOrFold(): Action {
    return { type: "check_or_fold" };
}
