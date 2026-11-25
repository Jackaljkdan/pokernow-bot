import { describe, expect, it } from "vitest";
import { cardsFromString, cardToIndex, DeckSize, indexToCard, indexToString } from "./cardIndex";
import { evaluateHand, getHandCategory, HandCategory } from "./handEvaluator";
import { RandomSource, seededRandom } from "./random";

function score(cards: string) {
    return evaluateHand(cardsFromString(cards));
}

function category(cards: string) {
    return getHandCategory(score(cards));
}

describe("cardIndex", () => {
    it("parses and prints cards", () => {
        const cards = cardsFromString("As 2c 10h Td");
        expect(cards.map(indexToString)).toEqual(["As", "2c", "Th", "Td"]);
    });

    it("converts the State card format", () => {
        const aceOfSpades: Card = { value: { name: "A", code: 14 }, suit: "s" };
        const tenOfHearts: Card = { value: { name: "10", code: 10 }, suit: "h" };
        expect(indexToString(cardToIndex(aceOfSpades))).toBe("As");
        expect(indexToString(cardToIndex(tenOfHearts))).toBe("Th");
    });

    it("converts every card to the State format and back", () => {
        for (let card = 0; card < DeckSize; card++)
            expect(cardToIndex(indexToCard(card))).toBe(card);

        expect(indexToCard(cardsFromString("Th")[0])).toEqual({ value: { name: "10", code: 10 }, suit: "h" });
        expect(indexToCard(cardsFromString("Ac")[0])).toEqual({ value: { name: "A", code: 14 }, suit: "c" });
    });

    it("rejects invalid cards", () => {
        expect(() => cardsFromString("Xs")).toThrow();
        expect(() => cardsFromString("Ax")).toThrow();
        expect(() => evaluateHand(cardsFromString("As Ks"))).toThrow();
    });
});

describe("evaluateHand categories", () => {
    it.each([
        ["As Kd 9h 7c 3s 2d 4h", HandCategory.HighCard],
        ["As Ad 9h 7c 3s", HandCategory.Pair],
        ["As Ad 9h 9c 3s", HandCategory.TwoPair],
        ["As Ad Ah 7c 3s", HandCategory.ThreeOfAKind],
        ["9s Td Jh Qc Ks", HandCategory.Straight],
        ["As 2d 3h 4c 5s", HandCategory.Straight],
        ["As Ks 9s 7s 3s", HandCategory.Flush],
        ["As Ad Ah 7c 7s", HandCategory.FullHouse],
        ["As Ad Ah Ac 7s", HandCategory.FourOfAKind],
        ["9s Ts Js Qs Ks", HandCategory.StraightFlush],
        ["Ts Js Qs Ks As", HandCategory.StraightFlush],
        ["As 2s 3s 4s 5s", HandCategory.StraightFlush],
    ])("%s is category %i", (cards, expected) => {
        expect(category(cards)).toBe(expected);
    });

    it("does not wrap straights around the ace", () => {
        expect(category("Qs Kd Ah 2c 3s")).toBe(HandCategory.HighCard);
    });
});

describe("evaluateHand ordering", () => {
    it("ranks the categories in the right order", () => {
        const hands = [
            "As Kd 9h 7c 3s",
            "2s 2d 4h 5c 7s",
            "2s 2d 3h 3c 5s",
            "2s 2d 2h 4c 5s",
            "As 2d 3h 4c 5s",
            "2s 3s 4s 5s 7s",
            "2s 2d 2h 3c 3s",
            "2s 2d 2h 2c 3s",
            "As 2s 3s 4s 5s",
        ];

        for (let i = 1; i < hands.length; i++)
            expect(score(hands[i]), `${hands[i]} > ${hands[i - 1]}`).toBeGreaterThan(score(hands[i - 1]));
    });

    it("compares within a category by rank then kickers", () => {
        expect(score("As Ad Kh 7c 3s")).toBeGreaterThan(score("Ks Kd Ah 7c 3s"));
        expect(score("As Ad Kh 7c 3s")).toBeGreaterThan(score("As Ad Qh 7c 3s"));
        expect(score("As Ad Kh 7c 4s")).toBeGreaterThan(score("As Ad Kh 7c 3s"));
        expect(score("As Ad 3h 3c 5s")).toBeGreaterThan(score("Ks Kd Qh Qc As"));
        expect(score("As Ad 3h 3c 5s")).toBeGreaterThan(score("As Ad 3h 3c 4s"));
        expect(score("3s 3d 3h 2c 2s")).toBeGreaterThan(score("2s 2d 2h Ac As"));
        expect(score("As Ks 9s 7s 3s")).toBeGreaterThan(score("As Ks 9s 6s 4s"));
    });

    it("ranks the wheel as the lowest straight", () => {
        expect(score("2s 3d 4h 5c 6s")).toBeGreaterThan(score("As 2d 3h 4c 5s"));
        expect(score("2s 3s 4s 5s 6s")).toBeGreaterThan(score("As 2s 3s 4s 5s"));
    });

    it("ignores suits and card order for equal hands", () => {
        expect(score("As Kd 9h 7c 3s")).toBe(score("3d 7h 9c Kc Ah"));
    });
});

describe("evaluateHand with 7 cards", () => {
    it("picks the best five cards", () => {
        // two three of a kind make a full house with the higher one
        expect(score("Ks Kd Kh 7c 7s 7d 2h")).toBe(score("Ks Kd Kh 7c 7s"));
        // three pairs: best two pairs plus the best remaining card as kicker
        expect(score("As Ad 9h 9c 5s 5d Kh")).toBe(score("As Ad 9h 9c Kh"));
        expect(score("As Ad 9h 9c 5s 5d 2h")).toBe(score("As Ad 9h 9c 5s"));
        // six suited cards: flush with the top five
        expect(score("As Ks 9s 7s 3s 2s Qd")).toBe(score("As Ks 9s 7s 3s"));
        // straight flush beats a higher plain straight
        expect(category("5s 6s 7s 8s 9s Td Jh")).toBe(HandCategory.StraightFlush);
        // four of a kind uses the best kicker, even from a pair
        expect(score("As Ad Ah Ac Ks Kd 2h")).toBe(score("As Ad Ah Ac Ks"));
        // six cards in a row: the highest straight
        expect(score("4s 5d 6h 7c 8s 9d 2h")).toBe(score("5d 6h 7c 8s 9d"));
    });

    it("splits when the board plays", () => {
        const board = "Ts Js Qd Kc Ah";
        expect(score(board + " 2c 3d")).toBe(score(board + " 4h 5h"));
    });

    it("always equals the best of its 5-card subsets", () => {
        const random = seededRandom(42);

        for (let sample = 0; sample < 20000; sample++) {
            const cards = drawDistinct(7, random);

            let best = -1;
            for (const subset of combinations(cards, 5))
                best = Math.max(best, evaluateHand(subset));

            expect(evaluateHand(cards), cards.map(indexToString).join(" ")).toBe(best);
        }
    });
});

describe("evaluateHand on every 5-card hand", () => {
    // well known poker counts over all C(52, 5) = 2,598,960 hands
    it("matches the known category frequencies and distinct hand values", () => {
        const counts = new Array(9).fill(0);
        const distinctScores = new Set<number>();
        const hand = [0, 0, 0, 0, 0];

        for (hand[0] = 0; hand[0] < DeckSize; hand[0]++)
            for (hand[1] = hand[0] + 1; hand[1] < DeckSize; hand[1]++)
                for (hand[2] = hand[1] + 1; hand[2] < DeckSize; hand[2]++)
                    for (hand[3] = hand[2] + 1; hand[3] < DeckSize; hand[3]++)
                        for (hand[4] = hand[3] + 1; hand[4] < DeckSize; hand[4]++) {
                            const handScore = evaluateHand(hand);
                            counts[getHandCategory(handScore)]++;
                            distinctScores.add(handScore);
                        }

        expect(counts).toEqual([
            1302540,  // high card
            1098240,  // pair
            123552,   // two pair
            54912,    // three of a kind
            10200,    // straight
            5108,     // flush
            3744,     // full house
            624,      // four of a kind
            40,       // straight flush, royal included
        ]);
        expect(distinctScores.size).toBe(7462);
    });
});

function* combinations<T>(items: T[], size: number, start = 0, prefix: T[] = []): Generator<T[]> {
    if (prefix.length === size) {
        yield prefix;
        return;
    }

    for (let i = start; i < items.length; i++)
        yield* combinations(items, size, i + 1, [...prefix, items[i]]);
}

function drawDistinct(count: number, random: RandomSource) {
    const cards = new Set<number>();
    while (cards.size < count)
        cards.add(Math.floor(random() * DeckSize));
    return [...cards];
}
