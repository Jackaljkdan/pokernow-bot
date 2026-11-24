import { CardIndex, DeckSize, indexToString } from "./cardIndex";
import { evaluateHand } from "./handEvaluator";
import { RandomSource } from "./random";

export const MaxOpponents = 9;

export type EquityResult = {
    /**
     * Fraction of deals won outright
     */
    win: number,
    /**
     * Fraction of deals where the pot was split with at least one opponent
     */
    tie: number,
    /**
     * Expected share of the pot: a win counts 1, a split among k players counts 1/k.
     * This is the number to compare with the pot odds.
     */
    equity: number,
    samples: number,
};

/**
 * Estimates the chance of winning by playing out `samples` random deals (Monte Carlo):
 * each deal gives the opponents random hole cards and completes the board at random,
 * using only cards that are not already visible.
 *
 * Opponents are assumed to hold random cards, i.e. this ignores what their bets suggest.
 */
export function estimateEquity(
    hand: CardIndex[],
    board: CardIndex[],
    opponents: number,
    samples: number,
    random: RandomSource = Math.random,
): EquityResult {
    validateInput(hand, board, opponents, samples);

    const known = new Set([...hand, ...board]);
    const deck: CardIndex[] = [];
    for (let card = 0; card < DeckSize; card++)
        if (!known.has(card))
            deck.push(card);

    const missingBoardCards = 5 - board.length;
    const cardsPerDeal = missingBoardCards + 2 * opponents;

    // reused on every deal to avoid allocating in the hot loop
    const fullBoard = [...board, 0, 0, 0, 0, 0].slice(0, 5);
    const myCards = [hand[0], hand[1], 0, 0, 0, 0, 0];
    const opponentCards = [0, 0, 0, 0, 0, 0, 0];

    let wins = 0;
    let ties = 0;
    let potShare = 0;

    for (let sample = 0; sample < samples; sample++) {
        // partial Fisher-Yates shuffle: only the first cardsPerDeal positions get random cards
        for (let i = 0; i < cardsPerDeal; i++) {
            const j = i + Math.floor(random() * (deck.length - i));
            const swap = deck[i];
            deck[i] = deck[j];
            deck[j] = swap;
        }

        for (let i = 0; i < missingBoardCards; i++)
            fullBoard[board.length + i] = deck[i];

        for (let i = 0; i < 5; i++) {
            myCards[2 + i] = fullBoard[i];
            opponentCards[2 + i] = fullBoard[i];
        }

        const myScore = evaluateHand(myCards);
        let bestOpponentScore = -1;
        let opponentsTiedWithMe = 0;

        for (let opponent = 0; opponent < opponents; opponent++) {
            opponentCards[0] = deck[missingBoardCards + 2 * opponent];
            opponentCards[1] = deck[missingBoardCards + 2 * opponent + 1];
            const opponentScore = evaluateHand(opponentCards);

            if (opponentScore > bestOpponentScore)
                bestOpponentScore = opponentScore;
            if (opponentScore === myScore)
                opponentsTiedWithMe++;
        }

        if (myScore > bestOpponentScore) {
            wins++;
            potShare += 1;
        }
        else if (myScore === bestOpponentScore) {
            ties++;
            potShare += 1 / (opponentsTiedWithMe + 1);
        }
    }

    return {
        win: wins / samples,
        tie: ties / samples,
        equity: potShare / samples,
        samples,
    };
}

function validateInput(hand: CardIndex[], board: CardIndex[], opponents: number, samples: number) {
    if (hand.length !== 2)
        throw new Error("hand must have 2 cards, got " + hand.length);

    if (![0, 3, 4, 5].includes(board.length))
        throw new Error("board must have 0, 3, 4 or 5 cards, got " + board.length);

    if (!Number.isInteger(opponents) || opponents < 1 || opponents > MaxOpponents)
        throw new Error(`opponents must be between 1 and ${MaxOpponents}, got ${opponents}`);

    if (!Number.isInteger(samples) || samples < 1)
        throw new Error("samples must be a positive integer, got " + samples);

    const cards = [...hand, ...board];
    for (const card of cards)
        if (!Number.isInteger(card) || card < 0 || card >= DeckSize)
            throw new Error("invalid card index: " + card);

    if (new Set(cards).size !== cards.length)
        throw new Error("duplicate cards: " + cards.map(indexToString).join(" "));
}
