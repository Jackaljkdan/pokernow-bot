import { describe, expect, it } from "vitest";
import { cardsFromString, indexToCard } from "../ai/monteClaudio/cardIndex";
import { chenScore, getHandStrength } from "./styleBots";

const cards = (text: string) => cardsFromString(text).map(indexToCard);

function chen(text: string) {
    const [a, b] = cards(text);
    return chenScore(a, b);
}

function strength(hole: string, board: string) {
    return getHandStrength(cards(hole), cards(board));
}

describe("chenScore", () => {
    it("scores pairs as double the card, at least 5", () => {
        expect(chen("As Ah")).toBe(20);
        expect(chen("Ks Kh")).toBe(16);
        expect(chen("5s 5h")).toBe(5);
        expect(chen("2s 2h")).toBe(5);
    });

    it("adds 2 for suited cards", () => {
        expect(chen("As Ks")).toBe(12);
        expect(chen("As Kh")).toBe(10);
    });

    it("subtracts the gap, and adds 1 for connected cards below a queen", () => {
        // J = 6, +2 suited, +1 connected below Q
        expect(chen("Js Ts")).toBe(9);
        // 7 = 3.5, gap of 4 or more: -5, rounded up
        expect(chen("7s 2h")).toBe(-1);
    });
});

describe("getHandStrength", () => {
    it("rates top pair and overpairs good, lower pairs weak", () => {
        expect(strength("Ks 9h", "Kd 7c 2s")).toBe("good");
        expect(strength("Qs Qh", "Jd 7c 2s")).toBe("good");
        expect(strength("7s 6h", "Kd 7c 2s")).toBe("weak");
        expect(strength("5s 5h", "Kd 7c 2s")).toBe("weak");
    });

    it("rates sets, two pair with both hole cards and better as monsters", () => {
        expect(strength("7s 7h", "Kd 7c 2s")).toBe("monster");
        expect(strength("Ks 7h", "Kd 7c 2s")).toBe("monster");
        expect(strength("As 3s", "Ks 7s 2s")).toBe("monster");
    });

    it("does not count a pair on the board as its own", () => {
        expect(strength("As 3h", "Kd Kc 8s")).toBe("nothing");
        // two pair, but only the kings come from the hole cards
        expect(strength("Ah Kh", "Kd 8c 8s")).toBe("good");
    });

    it("finds flush and open-ended straight draws", () => {
        expect(strength("As 3s", "Ks 7s 2d")).toBe("draw");
        expect(strength("9h 8d", "7s 6c 2d")).toBe("draw");
        expect(strength("Ah 3d", "Ks 9c 4d")).toBe("nothing");
    });
});
