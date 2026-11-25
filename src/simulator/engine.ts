import { sanitizeAction } from "../action";
import { CardIndex, cardRank, indexToCard, indexToString } from "../ai/statisticBot/cardIndex";
import { evaluateHand, getHandCategory, HandCategory } from "../ai/statisticBot/handEvaluator";
import { FlushRank, FourOfKindRank, FullHouseRank, HighCardRank, PairRank, RoyalFlushRank, StraightFlushRank, StraightRank, ThreeOfKindRank, TwoPairRank } from "../rank";
import { getPhaseFromBoardLength } from "../state";

/**
 * Plays single No-Limit Hold'em hands between bots, outside the browser.
 *
 * Bots get the same State they would read from the PokerNow page and their actions are
 * interpreted like the PokerNow buttons, so the extension bots run unchanged.
 *
 * Known simplifications:
 * - raise sizes follow the standard definitions (a pot raise is call + the pot after calling),
 *   PokerNow's own buttons might round or size slightly differently
 * - a short all-in raise reopens the betting like a full raise
 * - no burn cards, hole cards and board are taken from the deck in seat order (same odds)
 */

export type BotFunction = (state: State) => Action;

export type SeatSetup = {
    name: string,
    bot: BotFunction,
    stack: number,
};

export type BlindsConfig = {
    smallBlind: number,
    bigBlind: number,
};

export type HandResult = {
    /**
     * Per seat: chips at the end of the hand minus chips at the start
     */
    net: number[],
    /**
     * Per seat: how many times the bot threw an exception (it then checks or folds)
     */
    botErrors: number[],
    log: string[],
};

type Player = {
    seat: number,
    name: string,
    bot: BotFunction,
    stack: number,
    hole: CardIndex[],
    folded: boolean,
    /**
     * Chips put in during the current betting round
     */
    streetBet: number,
    /**
     * Chips put in during the whole hand
     */
    totalBet: number,
    hasActed: boolean,
};

/**
 * Plays one hand.
 *
 * @param deck at least 2 * seats + 5 distinct cards: seat i gets deck[2i] and deck[2i + 1],
 *             the board is the next 5 cards. Pass a shuffled deck, or a rigged one in tests.
 */
export function playHand(seats: SeatSetup[], buttonSeat: number, deck: CardIndex[], blinds: BlindsConfig): HandResult {
    const n = seats.length;

    if (n < 2 || n > 10)
        throw new Error("a hand needs 2 to 10 players, got " + n);
    if (seats.some(seat => seat.stack <= 0))
        throw new Error("every player needs chips to play a hand");
    if (deck.length < 2 * n + 5 || new Set(deck).size !== deck.length)
        throw new Error("the deck needs " + (2 * n + 5) + " distinct cards");

    const log: string[] = [];
    const botErrors = seats.map(() => 0);
    const players: Player[] = seats.map((seat, i) => ({
        seat: i,
        name: seat.name,
        bot: seat.bot,
        stack: seat.stack,
        hole: [deck[2 * i], deck[2 * i + 1]],
        folded: false,
        streetBet: 0,
        totalBet: 0,
        hasActed: false,
    }));
    const fullBoard = deck.slice(2 * n, 2 * n + 5);
    let board: CardIndex[] = [];

    const next = (seat: number) => (seat + 1) % n;
    const notFolded = () => players.filter(p => !p.folded);
    const canAct = (p: Player) => !p.folded && p.stack > 0;
    const potTotal = () => players.reduce((sum, p) => sum + p.totalBet, 0);

    let currentBet = 0;
    let lastRaiseSize = blinds.bigBlind;

    function put(p: Player, amount: number) {
        const chips = Math.min(amount, p.stack);
        p.stack -= chips;
        p.streetBet += chips;
        p.totalBet += chips;
        return chips;
    }

    // heads-up the button posts the small blind and acts first preflop
    const smallBlindSeat = n === 2 ? buttonSeat : next(buttonSeat);
    const bigBlindSeat = next(smallBlindSeat);

    log.push(`button: ${players[buttonSeat].name}`);
    for (const p of players)
        log.push(`${p.name} (${p.stack}) gets ${p.hole.map(indexToString).join(" ")}`);

    put(players[smallBlindSeat], blinds.smallBlind);
    put(players[bigBlindSeat], blinds.bigBlind);
    currentBet = Math.max(players[smallBlindSeat].streetBet, players[bigBlindSeat].streetBet);
    log.push(`${players[smallBlindSeat].name} posts ${players[smallBlindSeat].streetBet}, ${players[bigBlindSeat].name} posts ${players[bigBlindSeat].streetBet}`);

    function buildState(p: Player): State {
        const pot = potTotal();
        const streetBets = players.reduce((sum, other) => sum + other.streetBet, 0);
        const hand = p.hole.map(indexToCard);
        const boardCards = board.map(indexToCard);

        return {
            phase: getPhaseFromBoardLength(board.length),
            handRank: getHandRank(p.hole, board),
            hand,
            board: boardCards,
            handPlusBoard: [...hand, ...boardCards],
            bigBlind: blinds.bigBlind,
            stack: p.stack,
            pot,
            prevPhasePot: pot - streetBets,
            toCall: Math.min(currentBet - p.streetBet, p.stack),
            opponents: players.filter(other => other !== p && !other.folded).length,
        };
    }

    function askBot(p: Player): Action {
        const state = buildState(p);
        let action: Action | undefined;

        try {
            action = p.bot(state);
        }
        catch (err) {
            botErrors[p.seat]++;
            action = undefined;
        }

        return sanitizeAction(action, state);
    }

    function applyAction(p: Player, action: Action) {
        const owed = currentBet - p.streetBet;
        const othersCanAct = players.some(other => other !== p && canAct(other));

        if (action.type === "check_or_fold") {
            if (owed === 0) {
                log.push(`${p.name} checks`);
            }
            else {
                p.folded = true;
                log.push(`${p.name} folds`);
            }
            return;
        }

        // raising is pointless when nobody can respond, and impossible when calling takes all the chips
        if (action.type === "call" || !othersCanAct || p.stack <= owed) {
            if (owed === 0) {
                log.push(`${p.name} checks`);
            }
            else {
                const chips = put(p, owed);
                log.push(`${p.name} calls ${chips}` + (p.stack === 0 ? " (all-in)" : ""));
            }
            return;
        }

        const potAfterCall = potTotal() + owed;
        const minRaiseTo = currentBet + lastRaiseSize;
        const allInTo = p.streetBet + p.stack;

        let target: number;
        switch (action.raiseAmount) {
            case "1/2_pot": target = currentBet + Math.floor(potAfterCall / 2); break;
            case "pot": target = currentBet + potAfterCall; break;
            case "all_in": target = allInTo; break;
            case "min":
            default: target = minRaiseTo; break;
        }

        const raiseTo = Math.min(Math.max(target, minRaiseTo), allInTo);
        const raiseSize = raiseTo - currentBet;
        put(p, raiseTo - p.streetBet);

        log.push(`${p.name} ${currentBet === 0 ? "bets" : "raises to"} ${raiseTo} (${action.raiseAmount})` + (p.stack === 0 ? " (all-in)" : ""));

        if (raiseSize > lastRaiseSize)
            lastRaiseSize = raiseSize;
        currentBet = raiseTo;

        for (const other of players)
            if (other !== p)
                other.hasActed = false;
    }

    function bettingRound(firstSeat: number) {
        for (const p of players)
            p.hasActed = false;

        let seat = firstSeat;

        while (true) {
            if (notFolded().length <= 1)
                return;

            const pending = players.filter(p => canAct(p) && (!p.hasActed || p.streetBet < currentBet));
            if (pending.length === 0)
                return;

            // alone against all-in players and nothing owed: nobody left to bet against
            const actors = players.filter(canAct);
            if (actors.length === 1 && actors[0].streetBet >= currentBet)
                return;

            const p = players[seat];
            if (pending.includes(p)) {
                applyAction(p, askBot(p));
                p.hasActed = true;
            }

            seat = next(seat);
        }
    }

    const streets: { name: string, boardSize: number }[] = [
        { name: "preflop", boardSize: 0 },
        { name: "flop", boardSize: 3 },
        { name: "turn", boardSize: 4 },
        { name: "river", boardSize: 5 },
    ];

    for (const street of streets) {
        if (street.boardSize > 0) {
            board = fullBoard.slice(0, street.boardSize);
            log.push(`${street.name}: ${board.map(indexToString).join(" ")}`);

            for (const p of players)
                p.streetBet = 0;
            currentBet = 0;
            lastRaiseSize = blinds.bigBlind;
        }

        const firstSeat = street.boardSize === 0
            ? next(bigBlindSeat)
            : next(buttonSeat);

        bettingRound(firstSeat);

        if (notFolded().length <= 1)
            break;
    }

    const winnings = players.map(() => 0);
    const remaining = notFolded();

    if (remaining.length === 1) {
        winnings[remaining[0].seat] = potTotal();
        log.push(`${remaining[0].name} wins ${potTotal()} uncontested`);
    }
    else {
        board = fullBoard;
        distributeAtShowdown(players, board, buttonSeat, winnings, log);
    }

    const net = players.map((p, i) => p.stack + winnings[i] - seats[i].stack);
    return { net, botErrors, log };
}

/**
 * Splits the pot into a main pot and side pots by contribution level,
 * each going to the best hand among the players who contributed up to that level.
 * Uncalled chips form a top level with a single eligible player, so they go back to the bettor.
 */
function distributeAtShowdown(players: Player[], board: CardIndex[], buttonSeat: number, winnings: number[], log: string[]) {
    const n = players.length;
    const contenders = players.filter(p => !p.folded);
    const scores = new Map(contenders.map(p => [p, evaluateHand([...p.hole, ...board])]));

    for (const p of contenders)
        log.push(`${p.name} shows ${p.hole.map(indexToString).join(" ")} (${getHandRank(p.hole, board).name})`);

    const levels = [...new Set(contenders.map(p => p.totalBet))].sort((a, b) => a - b);
    let previousLevel = 0;

    for (const level of levels) {
        let potPart = 0;
        for (const p of players)
            potPart += Math.min(p.totalBet, level) - Math.min(p.totalBet, previousLevel);

        const eligible = contenders.filter(p => p.totalBet >= level);
        const bestScore = Math.max(...eligible.map(p => scores.get(p)!));
        const winners = eligible.filter(p => scores.get(p) === bestScore);

        // odd chips go to the winners closest to the left of the button
        winners.sort((a, b) => ((a.seat - buttonSeat - 1 + n) % n) - ((b.seat - buttonSeat - 1 + n) % n));
        const share = Math.floor(potPart / winners.length);
        let oddChips = potPart - share * winners.length;

        for (const winner of winners) {
            winnings[winner.seat] += share + (oddChips > 0 ? 1 : 0);
            oddChips--;
        }

        if (potPart > 0)
            log.push(`${winners.map(p => p.name).join(", ")} ${winners.length > 1 ? "split" : "wins"} ${potPart}`);

        previousLevel = level;
    }

    // chips of folded players above every contender's level: not possible in a valid hand
    const leftover = players.reduce((sum, p) => sum + Math.max(0, p.totalBet - previousLevel), 0);
    if (leftover > 0)
        throw new Error("chips left over after showdown: " + leftover);
}

/**
 * The hand rank PokerNow shows under the player's cards (hand plus board)
 */
export function getHandRank(hole: CardIndex[], board: CardIndex[]): HandRank {
    if (board.length === 0)
        return cardRank(hole[0]) === cardRank(hole[1]) ? PairRank : HighCardRank;

    const score = evaluateHand([...hole, ...board]);

    switch (getHandCategory(score)) {
        case HandCategory.HighCard: return HighCardRank;
        case HandCategory.Pair: return PairRank;
        case HandCategory.TwoPair: return TwoPairRank;
        case HandCategory.ThreeOfAKind: return ThreeOfKindRank;
        case HandCategory.Straight: return StraightRank;
        case HandCategory.Flush: return FlushRank;
        case HandCategory.FullHouse: return FullHouseRank;
        case HandCategory.FourOfAKind: return FourOfKindRank;
        case HandCategory.StraightFlush:
            // the first tie-break rank of a straight flush is its highest card
            return ((score >> 16) & 0xF) === 12 ? RoyalFlushRank : StraightFlushRank;
    }
}
