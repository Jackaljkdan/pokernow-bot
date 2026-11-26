import { afterEach, describe, expect, it } from "vitest";
import { CardIndex, cardsFromString, DeckSize } from "../ai/monteClaudio/cardIndex";
import { seededRandom } from "../ai/monteClaudio/random";
import { FlopPhase, PreflopPhase } from "../state";
import { PairRank, RoyalFlushRank, StraightFlushRank } from "../rank";
import { randomAction } from "./baselineBots";
import { BotFunction, getHandRank, playHand, SeatSetup } from "./engine";
import { runSimulation, SimulationConfig } from "./simulation";

const blinds = { smallBlind: 10, bigBlind: 20 };

const fold: BotFunction = () => ({ type: "check_or_fold" });
const call: BotFunction = () => ({ type: "call" });
const raise = (raiseAmount: RaiseAmount): BotFunction => () => ({ type: "raise", raiseAmount });
const shove = raise("all_in");

function seat(name: string, bot: BotFunction, stack = 2000): SeatSetup {
    return { name, bot, stack };
}

/**
 * Hole cards per seat, then the board
 */
function rigDeck(holes: string[], board: string): CardIndex[] {
    return cardsFromString(holes.join(" ") + " " + board);
}

const dryBoard = "2c 7d 9h Js 3c";

describe("playHand", () => {
    it("gives the blinds to the big blind when the small blind folds heads-up", () => {
        const result = playHand([seat("a", fold), seat("b", call)], 0, rigDeck(["As Ah", "7c 2d"], dryBoard), blinds);
        expect(result.net).toEqual([-10, 10]);
    });

    it("goes to showdown when both players check it down", () => {
        const result = playHand([seat("a", call), seat("b", call)], 0, rigDeck(["As Ah", "8s 4d"], dryBoard), blinds);
        expect(result.net).toEqual([20, -20]);
    });

    it("follows the order of action, big blind option included", () => {
        const calls: string[] = [];
        const recorder = (name: string): BotFunction => state => {
            calls.push(`${state.phase.name} ${name} toCall=${state.toCall}`);
            return { type: "call" };
        };

        // 3 players, button on seat 0: small blind seat 1, big blind seat 2
        playHand([seat("btn", recorder("btn")), seat("sb", recorder("sb")), seat("bb", recorder("bb"))], 0, rigDeck(["As Ah", "Ks Kh", "Qs Qh"], dryBoard), blinds);

        expect(calls.slice(0, 6)).toEqual([
            "preflop btn toCall=20",
            "preflop sb toCall=10",
            "preflop bb toCall=0",
            "flop sb toCall=0",
            "flop bb toCall=0",
            "flop btn toCall=0",
        ]);
    });

    it("lets the button act first preflop and last after the flop heads-up", () => {
        const calls: string[] = [];
        const recorder = (name: string): BotFunction => state => {
            calls.push(`${state.phase.name} ${name}`);
            return { type: "call" };
        };

        playHand([seat("btn", recorder("btn")), seat("bb", recorder("bb"))], 0, rigDeck(["As Ah", "Ks Kh"], dryBoard), blinds);
        expect(calls.slice(0, 4)).toEqual(["preflop btn", "preflop bb", "flop bb", "flop btn"]);
    });

    it("sizes raises from the pot after calling", () => {
        const seen: State[] = [];
        const watcher: BotFunction = state => {
            seen.push(state);
            return { type: "check_or_fold" };
        };

        // button/small blind owes 10 into a pot of 30: a pot raise is to 20 + 40 = 60
        playHand([seat("a", raise("pot")), seat("b", watcher)], 0, rigDeck(["As Ah", "Ks Kh"], dryBoard), blinds);
        expect(seen[0].toCall).toBe(40);
        expect(seen[0].pot).toBe(80);

        seen.length = 0;
        // half pot: to 20 + 20 = 40
        playHand([seat("a", raise("1/2_pot")), seat("b", watcher)], 0, rigDeck(["As Ah", "Ks Kh"], dryBoard), blinds);
        expect(seen[0].toCall).toBe(20);
        expect(seen[0].pot).toBe(60);
    });

    it("builds the state like the PokerNow page", () => {
        const flopStates: State[] = [];
        const watcher: BotFunction = state => {
            if (state.phase === FlopPhase)
                flopStates.push(state);
            return state.phase === PreflopPhase ? { type: "call" } : { type: "check_or_fold" };
        };

        // seat 0 (button, first to act 3-handed) folds, the blinds see a flop
        playHand([seat("btn", fold), seat("sb", watcher), seat("bb", watcher)], 0, rigDeck(["As Ah", "Ks Kh", "7s 2d"], dryBoard), blinds);

        const sbOnFlop = flopStates[0];
        expect(sbOnFlop.phase).toBe(FlopPhase);
        expect(sbOnFlop.board.map(card => card.value.name)).toEqual(["2", "7", "9"]);
        expect(sbOnFlop.handRank).toBe(PairRank);
        expect(sbOnFlop.pot).toBe(40);
        expect(sbOnFlop.prevPhasePot).toBe(40);
        expect(sbOnFlop.toCall).toBe(0);
        expect(sbOnFlop.stack).toBe(1980);
        expect(sbOnFlop.opponents).toBe(1);
        expect(sbOnFlop.bigBlind).toBe(20);
    });

    it("splits main and side pots by contribution", () => {
        // seat 0 is short and best, seat 1 second, seat 2 worst
        const result = playHand(
            [seat("short", shove, 100), seat("mid", shove, 300), seat("big", shove, 300)],
            0,
            rigDeck(["As Ah", "Ks Kh", "Qs Qh"], dryBoard),
            blinds,
        );

        // main pot 3 x 100 to short, side pot 2 x 200 to mid
        expect(result.net).toEqual([200, 100, -300]);
    });

    it("returns the part of a bet nobody could call", () => {
        const result = playHand([seat("big", shove, 2000), seat("short", call, 50)], 0, rigDeck(["8s 4d", "As Ah"], dryBoard), blinds);
        expect(result.net).toEqual([-50, 50]);
    });

    it("splits the pot when the board plays", () => {
        const result = playHand([seat("a", call), seat("b", call)], 0, rigDeck(["2c 3d", "4c 5d"], "Ts Js Qs Ks As"), blinds);
        expect(result.net).toEqual([0, 0]);
    });

    it("checks or folds when a bot throws", () => {
        const broken: BotFunction = () => {
            throw new Error("bug");
        };

        const result = playHand([seat("a", broken), seat("b", call)], 0, rigDeck(["As Ah", "7c 2d"], dryBoard), blinds);
        expect(result.net).toEqual([-10, 10]);
        expect(result.botErrors).toEqual([1, 0]);
    });

    describe("with random players", () => {
        afterEach(() => {
            Math.random = originalRandom;
        });

        const originalRandom = Math.random;

        it("never creates or loses chips", () => {
            Math.random = seededRandom(3);

            for (let hand = 0; hand < 3000; hand++) {
                const players = 2 + Math.floor(Math.random() * 5);
                const seats = Array.from({ length: players }, (_, i) =>
                    seat("p" + i, randomAction, 25 + Math.floor(Math.random() * 3000)));
                const deck = shuffle(Array.from({ length: DeckSize }, (_, i) => i));

                const result = playHand(seats, hand % players, deck, blinds);

                expect(result.net.reduce((sum, net) => sum + net, 0)).toBe(0);
                result.net.forEach((net, i) => expect(net).toBeGreaterThanOrEqual(-seats[i].stack));
            }
        });
    });
});

describe("getHandRank", () => {
    it("tells pairs preflop and royal flushes apart", () => {
        expect(getHandRank(cardsFromString("As Ad"), [])).toBe(PairRank);
        expect(getHandRank(cardsFromString("As Ks"), cardsFromString("Qs Js Ts"))).toBe(RoyalFlushRank);
        expect(getHandRank(cardsFromString("9s Ks"), cardsFromString("Qs Js Ts"))).toBe(StraightFlushRank);
    });
});

describe("runSimulation", () => {
    const config: SimulationConfig = {
        seats: ["checkFold", "alwaysCall"],
        deals: 200,
        duplicate: true,
        smallBlind: 10,
        bigBlind: 20,
        startingStack: 2000,
        seed: 1,
        monteClaudioEquitySamples: 200,
        printHands: 1,
    };

    it("is zero-sum heads-up and reproducible", () => {
        const first = runSimulation(config);
        const second = runSimulation(config);

        const [a, b] = first.bots;
        expect(a.bbPer100 + b.bbPer100).toBeCloseTo(0, 6);
        expect(first.bots).toEqual(second.bots);
        expect(first.hands).toBe(400);
        expect(first.sampleHands).toHaveLength(1);
    });

    it("shows that check/fold loses to always call", () => {
        const result = runSimulation(config);
        const checkFold = result.bots.find(bot => bot.name === "checkFold")!;
        // check/fold folds to every bet: it loses its blinds and never wins a showdown it could
        expect(checkFold.bbPer100 + checkFold.bbPer100Margin).toBeLessThan(0);
    });

    it("rejects unknown bots", () => {
        expect(() => runSimulation({ ...config, seats: ["nobody", "alwaysCall"] })).toThrow(/unknown bot/);
    });
});

function shuffle(deck: CardIndex[]) {
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}
