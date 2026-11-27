import { RandomSource } from "./random";
import { MonteClaudioConfig, MonteClaudioSettings } from "./monteClaudioConfig";

export type DecisionInput = {
    /**
     * Expected share of the pot against random hands, from estimateEquity
     */
    equity: number,
    toCall: number,
    /**
     * Total pot, including the bets of the current round
     */
    pot: number,
    opponents: number,
    /**
     * Preflop the big blind, afterwards 0. Calling just the blinds is not facing a bet:
     * only what an opponent put in above the big blind says something about their hand.
     */
    blindToCall: number,
};

export type Decision = {
    action: Action,
    /**
     * Human readable explanation, for the logs
     */
    reason: string,
};

/**
 * MonteClaudio's choice given its equity and the betting situation. See MonteClaudioConfig
 * for what each setting does. Pure apart from `random`, so it can be tested.
 */
export function decide(input: DecisionInput, settings: MonteClaudioSettings = MonteClaudioConfig, random: RandomSource = Math.random): Decision {
    const { equity, toCall, pot, opponents, blindToCall } = input;
    const fairShare = 1 / (opponents + 1);
    const noise = () => (random() * 2 - 1) * settings.thresholdNoise;
    // a fraction of the way from the fair share to 100%
    const bar = (fraction: number) => fairShare + (1 - fairShare) * fraction + noise();
    const percent = (value: number) => (value * 100).toFixed(1) + "%";

    if (toCall <= 0) {
        const betBar = bar(settings.betThreshold);

        if (equity >= betBar)
            return valueBet(equity, betBar, `value bet: equity ${percent(equity)} >= bet bar ${percent(betBar)}`);

        if (random() < settings.bluffFrequency / opponents)
            return bluff(`bluff bet: equity ${percent(equity)} < bet bar ${percent(betBar)}`);

        return { action: { type: "check_or_fold" }, reason: `check: equity ${percent(equity)} < bet bar ${percent(betBar)}` };
    }

    // a bet suggests a better than random hand: the bigger the bet, the less we trust our equity.
    // The blinds are forced, so they are not part of it
    const bet = Math.max(toCall - blindToCall, 0);
    const potBeforeBet = Math.max(pot - bet, 1);
    const adjustedEquity = equity ** (1 + settings.fearOfBigBets * bet / potBeforeBet);
    const potOdds = toCall / (pot + toCall);
    const callBar = potOdds + settings.callMargin + noise();
    const raiseBar = Math.max(bar(settings.raiseThreshold), callBar);
    const facing = `equity ${percent(equity)} adjusted to ${percent(adjustedEquity)} facing ${toCall} into ${pot}`;

    if (adjustedEquity >= raiseBar)
        return valueBet(adjustedEquity, raiseBar, `value raise: ${facing}, raise bar ${percent(raiseBar)}`);

    if (adjustedEquity >= callBar)
        return { action: { type: "call" }, reason: `call: ${facing}, call bar ${percent(callBar)} (pot odds ${percent(potOdds)})` };

    if (random() < settings.bluffRaiseFrequency / opponents)
        return bluff(`bluff raise: ${facing}, call bar ${percent(callBar)}`);

    return { action: { type: "check_or_fold" }, reason: `fold: ${facing}, call bar ${percent(callBar)} (pot odds ${percent(potOdds)})` };

    function valueBet(strengthEquity: number, barReached: number, reason: string): Decision {
        if (strengthEquity >= settings.allInMonsterEquity && random() < settings.allInMonsterProbability)
            return { action: { type: "raise", raiseAmount: "all_in" }, reason: reason + ", monster all-in" };

        // how far above the bar, from 0 (just made it) to 1 (certain win)
        const strength = (strengthEquity - barReached) / Math.max(1 - barReached, 0.01);
        const raiseAmount: RaiseAmount = strength < 0.4 ? "1/2_pot" : "pot";

        return { action: { type: "raise", raiseAmount }, reason: `${reason}, ${raiseAmount}` };
    }

    function bluff(reason: string): Decision {
        if (random() < settings.allInBluffProbability)
            return { action: { type: "raise", raiseAmount: "all_in" }, reason: reason + ", all-in" };

        const raiseAmount: RaiseAmount = random() < 0.5 ? "1/2_pot" : "pot";
        return { action: { type: "raise", raiseAmount }, reason: `${reason}, ${raiseAmount}` };
    }
}
