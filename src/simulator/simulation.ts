import { botActions } from "../ai/ai";
import { CardIndex, DeckSize } from "../ai/monteClaudio/cardIndex";
import { seededRandom } from "../ai/monteClaudio/random";
import { MonteClaudioConfig } from "../ai/monteClaudio/monteClaudioConfig";
import { alwaysCallAction, checkFoldAction, randomAction } from "./baselineBots";
import { BotFunction, playHand, SeatSetup } from "./engine";
import { SimulatorConfig } from "./simulatorConfig";
import { PlayerStyles, styleBot } from "./styleBots";

export type SimulationConfig = typeof SimulatorConfig;

export const SimulatorBots: Record<string, BotFunction> = {
    ...botActions,
    alwaysCall: alwaysCallAction,
    checkFold: checkFoldAction,
    random: randomAction,
    tag: styleBot(PlayerStyles.tag),
    fish: styleBot(PlayerStyles.fish),
    maniac: styleBot(PlayerStyles.maniac),
};

export type BotResult = {
    name: string,
    hands: number,
    /**
     * Average win rate in big blinds per 100 hands
     */
    bbPer100: number,
    /**
     * Half width of the 95% confidence interval of bbPer100
     */
    bbPer100Margin: number,
    errors: number,
};

export type SimulationResult = {
    bots: BotResult[],
    sampleHands: string[][],
    hands: number,
    seconds: number,
};

export function runSimulation(config: SimulationConfig): SimulationResult {
    const seatNames = config.seats;
    const n = seatNames.length;

    for (const name of seatNames)
        if (!(name in SimulatorBots))
            throw new Error(`unknown bot "${name}", available: ${Object.keys(SimulatorBots).join(", ")}`);

    const botNames = [...new Set(seatNames)];
    // per bot, one sample per deal: its average net chips per hand played in that deal
    const samples = new Map(botNames.map(name => [name, [] as number[]]));
    const handsPlayed = new Map(botNames.map(name => [name, 0]));
    const errors = new Map(botNames.map(name => [name, 0]));
    const sampleHands: string[][] = [];

    const originalRandom = Math.random;
    const originalSamples = MonteClaudioConfig.equitySamples;
    const startMs = performance.now();
    let hands = 0;

    try {
        // makes every random choice reproducible, the bots' included
        Math.random = seededRandom(config.seed);
        MonteClaudioConfig.equitySamples = config.monteClaudioEquitySamples;

        for (let deal = 0; deal < config.deals; deal++) {
            const deck = shuffledDeck();
            const buttonSeat = deal % n;
            const rotations = config.duplicate ? n : 1;
            const dealNet = new Map(botNames.map(name => [name, 0]));
            const dealHands = new Map(botNames.map(name => [name, 0]));

            for (let rotation = 0; rotation < rotations; rotation++) {
                const seating = seatNames.map((_, seat) => seatNames[(seat + rotation) % n]);
                const seats: SeatSetup[] = seating.map((name, seat) => ({
                    name: `${name}#${seat}`,
                    bot: quiet(SimulatorBots[name]),
                    stack: config.startingStack,
                }));

                const result = playHand(seats, buttonSeat, deck, config);
                hands++;

                if (sampleHands.length < config.printHands)
                    sampleHands.push(result.log);

                seating.forEach((name, seat) => {
                    dealNet.set(name, dealNet.get(name)! + result.net[seat]);
                    dealHands.set(name, dealHands.get(name)! + 1);
                    errors.set(name, errors.get(name)! + result.botErrors[seat]);
                });
            }

            for (const name of botNames) {
                samples.get(name)!.push(dealNet.get(name)! / dealHands.get(name)!);
                handsPlayed.set(name, handsPlayed.get(name)! + dealHands.get(name)!);
            }
        }
    }
    finally {
        Math.random = originalRandom;
        MonteClaudioConfig.equitySamples = originalSamples;
    }

    const bots = botNames.map(name => {
        const values = samples.get(name)!;
        const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
        const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / Math.max(values.length - 1, 1);
        const standardError = Math.sqrt(variance / values.length);

        return {
            name,
            hands: handsPlayed.get(name)!,
            bbPer100: mean / config.bigBlind * 100,
            bbPer100Margin: 1.96 * standardError / config.bigBlind * 100,
            errors: errors.get(name)!,
        };
    });

    return {
        bots,
        sampleHands,
        hands,
        seconds: (performance.now() - startMs) / 1000,
    };
}

export function formatReport(result: SimulationResult, config: SimulationConfig) {
    const lines: string[] = [];

    result.sampleHands.forEach((log, i) => {
        lines.push(`--- sample hand ${i + 1}`);
        lines.push(...log);
    });

    lines.push("");
    lines.push(`seats: ${config.seats.join(", ")}`);
    lines.push(`${result.hands} hands (${config.deals} deals${config.duplicate ? ", duplicate" : ""}) in ${result.seconds.toFixed(1)}s, seed ${config.seed}`);
    lines.push("");
    lines.push("bot             hands     bb/100 (95% range)        errors");

    const sorted = [...result.bots].sort((a, b) => b.bbPer100 - a.bbPer100);
    for (const bot of sorted) {
        const rate = `${bot.bbPer100 >= 0 ? "+" : ""}${bot.bbPer100.toFixed(1)}`;
        const range = `${(bot.bbPer100 - bot.bbPer100Margin).toFixed(1)} .. ${(bot.bbPer100 + bot.bbPer100Margin).toFixed(1)}`;
        lines.push(`${bot.name.padEnd(15)} ${String(bot.hands).padStart(6)} ${rate.padStart(10)} (${range})`.padEnd(51) + ` ${bot.errors}`);
    }

    lines.push("");
    lines.push("A bot is clearly better than another only when their 95% ranges do not overlap.");

    return lines.join("\n");
}

function shuffledDeck(): CardIndex[] {
    const deck = Array.from({ length: DeckSize }, (_, i) => i);

    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    return deck;
}

/**
 * The extension bots log every decision to the console, too much for thousands of hands
 */
function quiet(bot: BotFunction): BotFunction {
    return state => {
        const { log, warn, info } = console;
        console.log = console.warn = console.info = () => {};

        try {
            return bot(state);
        }
        finally {
            Object.assign(console, { log, warn, info });
        }
    };
}
