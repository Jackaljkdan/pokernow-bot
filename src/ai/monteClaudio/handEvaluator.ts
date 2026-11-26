import { CardIndex, cardRank, cardSuit } from "./cardIndex";

/**
 * Hand categories, from worst to best. A royal flush is just the best straight flush.
 */
export enum HandCategory {
    HighCard = 0,
    Pair = 1,
    TwoPair = 2,
    ThreeOfAKind = 3,
    Straight = 4,
    Flush = 5,
    FullHouse = 6,
    FourOfAKind = 7,
    StraightFlush = 8,
}

/**
 * Hand strength as a single number: the higher wins, equal means split pot.
 *
 * Layout: category * 2^20, then up to five tie-break ranks of 4 bits each,
 * most important first (e.g. for two pair: high pair, low pair, kicker).
 */
export type HandScore = number;

const AceRank = 12;
const FiveRank = 3;
const WheelMask = (1 << AceRank) | 0b1111;  // A 2 3 4 5

/**
 * Scores the best 5-card hand that can be made from 5 to 7 cards.
 */
export function evaluateHand(cards: CardIndex[]): HandScore {
    if (cards.length < 5 || cards.length > 7)
        throw new Error("can evaluate 5 to 7 cards, got " + cards.length);

    const rankCounts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const suitCounts = [0, 0, 0, 0];
    const suitMasks = [0, 0, 0, 0];  // per suit, bit r set when rank r is present
    let rankMask = 0;

    for (const card of cards) {
        const rank = cardRank(card);
        const suit = cardSuit(card);
        rankCounts[rank]++;
        suitCounts[suit]++;
        suitMasks[suit] |= 1 << rank;
        rankMask |= 1 << rank;
    }

    let flushMask = 0;
    for (let suit = 0; suit < 4; suit++)
        if (suitCounts[suit] >= 5)
            flushMask = suitMasks[suit];

    if (flushMask !== 0) {
        const straightFlushHigh = findStraightHigh(flushMask);
        if (straightFlushHigh >= 0)
            return makeScore(HandCategory.StraightFlush, [straightFlushHigh]);
    }

    // ranks grouped by how many times they appear, each list from highest to lowest
    let fourRank = -1;
    const threeRanks: number[] = [];
    const pairRanks: number[] = [];
    const singleRanks: number[] = [];

    for (let rank = AceRank; rank >= 0; rank--) {
        switch (rankCounts[rank]) {
            case 4: fourRank = rank; break;
            case 3: threeRanks.push(rank); break;
            case 2: pairRanks.push(rank); break;
            case 1: singleRanks.push(rank); break;
        }
    }

    if (fourRank >= 0)
        return makeScore(HandCategory.FourOfAKind, [fourRank, highestRankExcept(rankMask, [fourRank])]);

    if (threeRanks.length >= 2)
        return makeScore(HandCategory.FullHouse, [threeRanks[0], threeRanks[1]]);

    if (threeRanks.length === 1 && pairRanks.length >= 1)
        return makeScore(HandCategory.FullHouse, [threeRanks[0], pairRanks[0]]);

    if (flushMask !== 0)
        return makeScore(HandCategory.Flush, highestRanks(flushMask, 5));

    const straightHigh = findStraightHigh(rankMask);
    if (straightHigh >= 0)
        return makeScore(HandCategory.Straight, [straightHigh]);

    if (threeRanks.length === 1)
        return makeScore(HandCategory.ThreeOfAKind, [threeRanks[0], ...singleRanks.slice(0, 2)]);

    if (pairRanks.length >= 2) {
        const kicker = highestRankExcept(rankMask, [pairRanks[0], pairRanks[1]]);
        return makeScore(HandCategory.TwoPair, [pairRanks[0], pairRanks[1], kicker]);
    }

    if (pairRanks.length === 1)
        return makeScore(HandCategory.Pair, [pairRanks[0], ...singleRanks.slice(0, 3)]);

    return makeScore(HandCategory.HighCard, singleRanks.slice(0, 5));
}

export function getHandCategory(score: HandScore): HandCategory {
    return score >> 20;
}

/**
 * Returns the rank of the highest card of the best straight in the mask,
 * -1 if there is none. The wheel (A 2 3 4 5) counts as five high.
 */
function findStraightHigh(mask: number) {
    for (let high = AceRank; high >= 4; high--) {
        const straightMask = 0b11111 << (high - 4);
        if ((mask & straightMask) === straightMask)
            return high;
    }

    if ((mask & WheelMask) === WheelMask)
        return FiveRank;

    return -1;
}

function highestRanks(mask: number, count: number) {
    const ranks: number[] = [];

    for (let rank = AceRank; rank >= 0 && ranks.length < count; rank--)
        if (mask & (1 << rank))
            ranks.push(rank);

    return ranks;
}

function highestRankExcept(mask: number, excluded: number[]) {
    for (let rank = AceRank; rank >= 0; rank--)
        if ((mask & (1 << rank)) && !excluded.includes(rank))
            return rank;

    return 0;  // unreachable with 5+ cards
}

function makeScore(category: HandCategory, tieBreakRanks: number[]): HandScore {
    let score = category;

    for (let i = 0; i < 5; i++)
        score = (score << 4) | (tieBreakRanks[i] ?? 0);

    return score;
}
