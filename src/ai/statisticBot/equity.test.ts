import { describe, expect, it } from "vitest";
import { CardIndex, cardsFromString, DeckSize } from "./cardIndex";
import { estimateEquity } from "./equity";
import { evaluateHand } from "./handEvaluator";
import { seededRandom } from "./random";

// about three standard deviations of the estimate with 20000+ samples
const MonteCarloTolerance = 0.01;

function equity(hand: string, board: string, opponents: number, samples: number, seed = 1) {
    return estimateEquity(cardsFromString(hand), cardsFromString(board), opponents, samples, seededRandom(seed));
}

describe("estimateEquity", () => {
    it("splits evenly when the board is unbeatable", () => {
        for (const opponents of [1, 3, 9]) {
            const result = equity("2c 3d", "Ts Js Qs Ks As", opponents, 2000);
            expect(result.win).toBe(0);
            expect(result.tie).toBe(1);
            expect(result.equity).toBeCloseTo(1 / (opponents + 1), 10);
        }
    });

    it("always wins with the nuts on the river", () => {
        // royal flush in hand, nobody can tie it
        const result = equity("As Ks", "Qs Js Ts 2d 3c", 5, 2000);
        expect(result.win).toBe(1);
        expect(result.equity).toBe(1);
    });

    it("matches the exact equity on the river", () => {
        const cases: [string, string][] = [
            ["Ah Kd", "Ac 7s 2d 9h Jc"],  // top pair top kicker
            ["5c 5d", "Kh Qh 8s 3c 2h"],  // underpair on a flush board
            ["7h 2c", "As Kd 9h 4c 3s"],  // nothing
        ];

        for (const [hand, board] of cases) {
            const exact = exactHeadsUpEquity(cardsFromString(hand), cardsFromString(board));
            const estimated = equity(hand, board, 1, 20000).equity;
            expect(Math.abs(estimated - exact), `${hand} on ${board}: ${estimated} vs exact ${exact}`).toBeLessThan(MonteCarloTolerance);
        }
    });

    it("matches the exact equity on the turn", () => {
        const hand = "Ah Th";
        const board = "Kh 7h 2c 9s";  // nut flush draw
        const exact = exactHeadsUpEquity(cardsFromString(hand), cardsFromString(board));
        const estimated = equity(hand, board, 1, 20000).equity;
        expect(Math.abs(estimated - exact), `${estimated} vs exact ${exact}`).toBeLessThan(MonteCarloTolerance);
    });

    it("gives pocket aces the known 85.2% preflop against one random hand", () => {
        expect(Math.abs(equity("As Ah", "", 1, 50000).equity - 0.852)).toBeLessThan(MonteCarloTolerance);
    });

    it("loses equity as opponents are added", () => {
        let previous = 1;
        for (const opponents of [1, 2, 4, 8]) {
            const current = equity("As Ah", "", opponents, 10000).equity;
            expect(current).toBeLessThan(previous);
            previous = current;
        }
    });

    it("is reproducible with the same seed", () => {
        expect(equity("Qs Jd", "Th 9c 2s", 3, 5000, 7)).toEqual(equity("Qs Jd", "Th 9c 2s", 3, 5000, 7));
    });

    it("rejects invalid input", () => {
        expect(() => equity("As", "", 1, 100)).toThrow(/hand/);
        expect(() => equity("As Kd", "2c 3c", 1, 100)).toThrow(/board/);
        expect(() => equity("As Kd", "", 0, 100)).toThrow(/opponents/);
        expect(() => equity("As Kd", "", 10, 100)).toThrow(/opponents/);
        expect(() => equity("As Kd", "", 1, 0)).toThrow(/samples/);
        expect(() => equity("As Kd", "As 2c 3c", 1, 100)).toThrow(/duplicate/);
    });
});

/**
 * Exact equity against one opponent, enumerating every remaining board and opponent hand.
 * Only feasible from the turn on (~40000 cases), the reference for the Monte Carlo estimate.
 */
function exactHeadsUpEquity(hand: CardIndex[], board: CardIndex[]) {
    const known = new Set([...hand, ...board]);
    const deck: CardIndex[] = [];
    for (let card = 0; card < DeckSize; card++)
        if (!known.has(card))
            deck.push(card);

    const boards: CardIndex[][] = board.length === 5
        ? [board]
        : deck.map(card => [...board, card]);

    let potShare = 0;
    let deals = 0;

    for (const fullBoard of boards) {
        const myScore = evaluateHand([...hand, ...fullBoard]);
        const remaining = deck.filter(card => !fullBoard.includes(card));

        for (let i = 0; i < remaining.length; i++)
            for (let j = i + 1; j < remaining.length; j++) {
                const opponentScore = evaluateHand([remaining[i], remaining[j], ...fullBoard]);
                potShare += myScore > opponentScore ? 1 : myScore === opponentScore ? 0.5 : 0;
                deals++;
            }
    }

    return potShare / deals;
}
