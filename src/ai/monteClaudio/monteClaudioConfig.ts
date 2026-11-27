/**
 * Tunable parameters of MonteClaudio.
 * Rebuild the extension after changing them, and check changes with the simulator (npm run simulate).
 *
 * "Equity" is the expected share of the pot against opponents holding random cards (0 to 1).
 * The "fair share" is 1 / players in the hand: what a random hand would get.
 */
export const MonteClaudioConfig = {
    /**
     * How many random deals the equity estimate plays out on each decision.
     * More is more precise but slower: the error is about 0.5% at 10000,
     * and one decision takes roughly 10ms per opponent.
     */
    equitySamples: 10000,

    /**
     * Preflop, the equity is estimated against at most this many opponents, and the bars use the
     * same count. Most players fold preflop, while the pot odds only count the chips already in:
     * equity against everyone at the table made the bot fold almost every hand, AA included.
     * In the 6 player simulator 1 won the most (+131 bb/100 against ifThenElse, against +69 with 2
     * and +43 with 3) and folds about 1 preflop decision in 6 instead of 2 in 3.
     */
    preflopEquityOpponents: 1,

    /**
     * How much a bet makes the bot doubt its hand: facing a bet, equity becomes
     * equity ^ (1 + fearOfBigBets * bet / pot before the bet).
     * 0 trusts the random-cards equity, higher folds more to big bets.
     * E.g. with 1, facing a pot sized bet, 50% equity counts as 25% and 90% as 81%.
     * 0 lost badly in the simulator (-251 bb/100 heads-up). From 0.4 to 1.2 the results are within
     * the noise, heads-up and at 6 players; lower values fold less, which is more fun to play against.
     */
    fearOfBigBets: 0.6,

    /**
     * Extra equity required on top of the pot odds to call. Negative calls more loosely.
     */
    callMargin: 0.02,

    /**
     * Where a hand becomes strong enough to bet when nobody has bet yet, as a fraction of the way
     * from the fair share to 100%. Lower is more aggressive.
     * E.g. 0.2 heads-up: bet from 50% + 0.2 * 50% = 60% equity.
     */
    betThreshold: 0.2,

    /**
     * Same as betThreshold, but for raising when facing a bet (compared with the adjusted equity)
     */
    raiseThreshold: 0.35,

    /**
     * Chance of betting anyway with a weak hand when nobody has bet, divided by the number of
     * opponents (bluffing many players rarely works)
     */
    bluffFrequency: 0.15,

    /**
     * Chance of raising as a bluff instead of folding, facing a bet, divided by the number of opponents
     */
    bluffRaiseFrequency: 0.04,

    /**
     * Above this equity a bet or raise is all-in with probability allInMonsterProbability
     */
    allInMonsterEquity: 0.85,
    allInMonsterProbability: 0.25,

    /**
     * Chance that a bluff is an all-in
     */
    allInBluffProbability: 0.03,

    /**
     * Random noise added to every threshold, up to plus or minus this much, so the bot is less predictable
     */
    thresholdNoise: 0.03,
};

export type MonteClaudioSettings = typeof MonteClaudioConfig;
