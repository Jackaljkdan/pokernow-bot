import { describe, expect, it } from "vitest";
import { clampShowHandPercent, DefaultShowHandPercent, ShowHandDecider } from "./showHand";

function sequence(...values: number[]) {
    let i = 0;
    return () => values[i++ % values.length];
}

describe("ShowHandDecider", () => {
    it("rolls once per button appearance, not per tick", () => {
        let rolls = 0;
        const decider = new ShowHandDecider(() => { rolls++; return 0.99; });

        for (let tick = 0; tick < 20; tick++)
            expect(decider.shouldClick(true, 5)).toBe(false);

        expect(rolls).toBe(1);
    });

    it("keeps clicking while the button stays up after a winning roll", () => {
        const decider = new ShowHandDecider(() => 0.01);

        expect(decider.shouldClick(true, 5)).toBe(true);
        expect(decider.shouldClick(true, 5)).toBe(true);
    });

    it("rolls again when the button comes back", () => {
        const decider = new ShowHandDecider(sequence(0.99, 0.01));

        expect(decider.shouldClick(true, 5)).toBe(false);
        expect(decider.shouldClick(false, 5)).toBe(false);
        expect(decider.shouldClick(true, 5)).toBe(true);
    });

    it("never shows at 0% and always shows at 100%", () => {
        const never = new ShowHandDecider(() => 0);
        const always = new ShowHandDecider(() => 0.999999);

        expect(never.shouldClick(true, 0)).toBe(false);
        expect(always.shouldClick(true, 100)).toBe(true);
    });
});

describe("clampShowHandPercent", () => {
    it("clamps, rounds and falls back to the default", () => {
        expect(clampShowHandPercent(-3)).toBe(0);
        expect(clampShowHandPercent(250)).toBe(100);
        expect(clampShowHandPercent(7.6)).toBe(8);
        expect(clampShowHandPercent(NaN)).toBe(DefaultShowHandPercent);
    });
});
