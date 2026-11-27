import { describe, expect, it } from "vitest";
import { decide, DecisionInput } from "./decision";
import { MonteClaudioConfig, MonteClaudioSettings } from "./monteClaudioConfig";

// fixed values, so tuning the config does not break the expectations below.
// No threshold noise, so the bars are exact: heads-up bet bar 60%, raise bar 67.5%
const settings: MonteClaudioSettings = {
    ...MonteClaudioConfig,
    fearOfBigBets: 0.6,
    callMargin: 0.02,
    betThreshold: 0.2,
    raiseThreshold: 0.35,
    bluffFrequency: 0.15,
    bluffRaiseFrequency: 0.04,
    allInMonsterEquity: 0.85,
    allInMonsterProbability: 0.25,
    allInBluffProbability: 0.03,
    thresholdNoise: 0,
};

/**
 * A random source always returning the same value: low values trigger
 * bluffs and all-ins, high values avoid them
 */
const always = (value: number) => () => value;
const noRandomEvents = always(0.99);

function action(input: DecisionInput, random = noRandomEvents, custom = settings) {
    return decide(input, custom, random).action;
}

describe("decide when nobody has bet", () => {
    it("bets half pot just above the bet bar", () => {
        expect(action({ equity: 0.7, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 })).toEqual({ type: "raise", raiseAmount: "1/2_pot" });
    });

    it("bets pot well above the bet bar", () => {
        expect(action({ equity: 0.84, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 })).toEqual({ type: "raise", raiseAmount: "pot" });
    });

    it("sometimes goes all-in with a monster", () => {
        expect(action({ equity: 0.9, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 }, always(0.1))).toEqual({ type: "raise", raiseAmount: "all_in" });
        expect(action({ equity: 0.9, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 }, always(0.9))).toEqual({ type: "raise", raiseAmount: "pot" });
    });

    it("checks a weak hand, or bluffs it now and then", () => {
        expect(action({ equity: 0.4, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 })).toEqual({ type: "check_or_fold" });
        expect(action({ equity: 0.4, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 }, always(0.05))).toEqual({ type: "raise", raiseAmount: "1/2_pot" });
        expect(action({ equity: 0.4, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 }, always(0.01))).toEqual({ type: "raise", raiseAmount: "all_in" });
    });

    it("bluffs less against more opponents", () => {
        // 0.15 / 5 opponents = 3% chance, 0.05 is above it
        expect(action({ equity: 0.1, toCall: 0, pot: 100, opponents: 5, blindToCall: 0 }, always(0.05))).toEqual({ type: "check_or_fold" });
    });

    it("lowers the bars against more opponents", () => {
        // 4 opponents: fair share 20%, bet bar 20% + 80% * 0.2 = 36%
        expect(action({ equity: 0.4, toCall: 0, pot: 100, opponents: 4, blindToCall: 0 }).type).toBe("raise");
    });

    it("moves the bars with the noise", () => {
        const noisy = { ...settings, thresholdNoise: 0.03 };
        // bar 60% +- 3%: 61% bets with the bar at 57%, checks with it at 63%
        expect(action({ equity: 0.61, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 }, always(0), noisy).type).toBe("raise");
        expect(action({ equity: 0.61, toCall: 0, pot: 100, opponents: 1, blindToCall: 0 }, always(0.999), noisy).type).toBe("check_or_fold");
    });
});

describe("decide when facing a bet", () => {
    it("calls a small bet with a medium hand", () => {
        // pot odds 20 / 140 = 14%, adjusted equity 0.4 ^ 1.12 = 36%
        expect(action({ equity: 0.4, toCall: 20, pot: 120, opponents: 1, blindToCall: 0 })).toEqual({ type: "call" });
    });

    it("folds the same hand to a pot sized bet, because it fears big bets", () => {
        // pot odds 100 / 300 = 33%, adjusted equity 0.4 ^ 1.6 = 23%
        expect(action({ equity: 0.4, toCall: 100, pot: 200, opponents: 1, blindToCall: 0 })).toEqual({ type: "check_or_fold" });

        // without fear 40% is enough to call
        const fearless = { ...settings, fearOfBigBets: 0 };
        expect(action({ equity: 0.4, toCall: 100, pot: 200, opponents: 1, blindToCall: 0 }, noRandomEvents, fearless)).toEqual({ type: "call" });
    });

    it("raises with a monster", () => {
        // adjusted equity 0.95 ^ 1.6 = 92%, raise bar 67.5%
        expect(action({ equity: 0.95, toCall: 100, pot: 200, opponents: 1, blindToCall: 0 })).toEqual({ type: "raise", raiseAmount: "pot" });
    });

    it("never calls below the pot odds", () => {
        // pot odds 33%: even 2 random hands beat the raise bar here, but not the call bar
        const fearless = { ...settings, fearOfBigBets: 0 };
        expect(action({ equity: 0.3, toCall: 100, pot: 200, opponents: 4, blindToCall: 0 }, noRandomEvents, fearless)).toEqual({ type: "check_or_fold" });
    });

    it("rarely raises as a bluff instead of folding", () => {
        expect(action({ equity: 0.1, toCall: 100, pot: 200, opponents: 1, blindToCall: 0 }, always(0.035)).type).toBe("raise");
    });

    it("does not fear the big blind preflop, only a raise above it", () => {
        // 5 opponents, first to act: calling 20 into the 30 of the blinds is not facing a bet.
        // Fair share 16.7%, raise bar 16.7% + 83.3% * 0.35 = 45.8%
        expect(action({ equity: 0.49, toCall: 20, pot: 30, opponents: 5, blindToCall: 20 })).toEqual({ type: "raise", raiseAmount: "1/2_pot" });
        // a raise to 60: 40 above the big blind into the 50 before it, adjusted 0.6 ^ 1.48 = 47%,
        // pot odds 60 / 150 = 40%
        expect(action({ equity: 0.6, toCall: 60, pot: 90, opponents: 1, blindToCall: 20 })).toEqual({ type: "call" });
        expect(action({ equity: 0.6, toCall: 60, pot: 90, opponents: 1, blindToCall: 0 })).toEqual({ type: "check_or_fold" });
    });

    it("explains its choice", () => {
        const decision = decide({ equity: 0.4, toCall: 100, pot: 200, opponents: 1, blindToCall: 0 }, settings, noRandomEvents);
        expect(decision.reason).toMatch(/^fold: equity 40.0% adjusted to 23.1% facing 100 into 200/);
    });
});
