/**
 * Tunable parameters of StatisticBot.
 * Rebuild the extension after changing them.
 */
export const StatisticBotConfig = {
    /**
     * How many random deals the equity estimate plays out on each decision.
     * More is more precise but slower: the error is about 0.5% at 10000,
     * and one decision takes roughly 10ms per opponent.
     */
    equitySamples: 10000,
};
