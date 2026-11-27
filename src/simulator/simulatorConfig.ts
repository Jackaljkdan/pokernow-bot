/**
 * Settings of the offline simulator (src/simulator/simulate.ts, run it with `npm run simulate`).
 */
export const SimulatorConfig = {
    /**
     * Who sits at the table, one entry per seat (2 to 10 seats).
     * Extension bots: "ifThenElse", "monteClaudio".
     * Simulator only, playing like human players: "tag" (tight-aggressive, solid), "fish"
     * (loose-passive, casual), "maniac" (loose-aggressive), see styleBots.ts.
     * Simulator only, yardsticks any decent bot must beat: "alwaysCall", "checkFold", "random".
     * The same bot can take several seats, its results are then averaged.
     * The default is a mixed 6 player table, like a home game; heads-up is e.g. ["monteClaudio", "tag"].
     */
    seats: ["monteClaudio", "tag", "fish", "fish", "maniac", "ifThenElse"],

    /**
     * How many different deals to play. With duplicate on, each deal is played once per seat,
     * so the default table plays 6000 hands (about 20 seconds).
     */
    deals: 1000,

    /**
     * Replay every deal with the bots rotated through the seats, so each bot plays each set of
     * cards. This cancels most of the card luck, so far fewer hands are needed for a clear result.
     */
    duplicate: true,

    smallBlind: 10,
    bigBlind: 20,

    /**
     * Every hand starts with this stack, PokerNow's default table has 2000 chips (100 big blinds)
     */
    startingStack: 2000,

    /**
     * Same seed, same results: change it to get a different sequence of deals and random choices
     */
    seed: 1,

    /**
     * MonteClaudio equity samples in the simulator, lower than in the extension to run faster
     */
    monteClaudioEquitySamples: 1000,

    /**
     * How many hands to print in full, to check that the play makes sense
     */
    printHands: 2,
};
