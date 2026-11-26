/**
 * Compact card representation for fast hand evaluation: a number from 0 to 51.
 *
 * index = rank * 4 + suit, where rank goes from 0 (two) to 12 (ace)
 * and suit from 0 to 3 (clubs, diamonds, hearts, spades).
 */
export type CardIndex = number;

export const DeckSize = 52;

const SuitOrder: CardSuit[] = ["c", "d", "h", "s"];
const RankChars = "23456789TJQKA";

export function cardRank(card: CardIndex) {
    return card >> 2;
}

export function cardSuit(card: CardIndex) {
    return card & 3;
}

export function cardToIndex(card: Card): CardIndex {
    const rank = card.value.code - 2;
    const suit = SuitOrder.indexOf(card.suit);

    if (rank < 0 || rank > 12 || suit < 0)
        throw new Error("invalid card: " + JSON.stringify(card));

    return rank * 4 + suit;
}

/**
 * Back to the format of State cards, the inverse of cardToIndex
 */
export function indexToCard(card: CardIndex): Card {
    const code = (cardRank(card) + 2) as CardValueCode;
    const rankChar = RankChars[cardRank(card)];
    const name = (rankChar === "T" ? "10" : rankChar) as CardValueName;

    return {
        value: { name, code },
        suit: SuitOrder[cardSuit(card)],
    };
}

/**
 * Human readable form like "As" or "Td", useful for logs and tests
 */
export function indexToString(card: CardIndex) {
    return RankChars[cardRank(card)] + SuitOrder[cardSuit(card)];
}

/**
 * Parses cards written like "As Kd Th 2c", "10h" is accepted as well as "Th"
 */
export function cardsFromString(text: string): CardIndex[] {
    return text.trim().split(/\s+/).filter(token => token.length > 0).map(token => {
        const normalized = token.replace(/^10/, "T");
        const rank = RankChars.indexOf(normalized[0].toUpperCase());
        const suit = SuitOrder.indexOf(normalized[1]?.toLowerCase() as CardSuit);

        if (normalized.length !== 2 || rank < 0 || suit < 0)
            throw new Error("invalid card: " + token);

        return rank * 4 + suit;
    });
}
