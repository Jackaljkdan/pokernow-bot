import { getAction } from "./ai/ai";
import { getBigBlindValue, getShowHandButton, getState, isMyTurn } from "./ui";
import { performAction, sanitizeAction } from "./action";
import { DefaultBotId, getBotName, isBotId } from "./bots";
import { areCardsHidden, restoreCardsHidden, setCardsHidden } from "./hideCards";
import { clampShowHandPercent, loadShowHandPercent, saveShowHandPercent, ShowHandDecider } from "./showHand";


const timeoutMs = 500;
let botLoopTimeout: ReturnType<typeof setTimeout> | undefined;
let botRunning = false;
let loopGeneration = 0;

// sessionStorage is per tab and survives page refreshes,
// so each tab can run a different bot
const botIdStorageKey = "pokernowBot.botId";
let botId: BotId = loadBotId();
restoreCardsHidden();
let showHandPercent = loadShowHandPercent();
const showHandDecider = new ShowHandDecider();

console.log(`"pokerbot v${chrome.runtime.getManifest().version}"`);
console.log("selected bot: " + getBotName(botId));

function loadBotId(): BotId {
    try {
        const stored = sessionStorage.getItem(botIdStorageKey);
        if (isBotId(stored))
            return stored;
    }
    catch (err) {
        console.warn("can't read selected bot from session storage", err);
    }

    return DefaultBotId;
}

function setBotId(newBotId: BotId) {
    botId = newBotId;
    console.log("selected bot: " + getBotName(botId));

    try {
        sessionStorage.setItem(botIdStorageKey, botId);
    }
    catch (err) {
        console.warn("can't save selected bot to session storage", err);
    }
}

function startBotLoop() {
    stopBotLoop();

    console.log("starting bot: " + getBotName(botId));
    console.log("big blind: " + getBigBlindValue());

    botRunning = true;
    const generation = loopGeneration;

    // a stop (or restart) bumps loopGeneration, so callbacks still pending
    // from this loop, e.g. a raise in progress, don't keep it alive
    function scheduleNextLoop() {
        if (generation === loopGeneration)
            botLoopTimeout = setTimeout(botLoop, timeoutMs);
    }

    function botLoop() {
        if (isMyTurn()) {
            console.log("bot turn");

            let sanitizedAction: Action;

            try {
                const state = getState();
                console.log("state: ", state);

                let action: Action | undefined;

                try {
                    action = getAction(state, botId);
                    console.log(`bot action (${getBotName(botId)}):`, action);
                }
                catch (err) {
                    action = undefined;
                    console.error("bot error:", err);
                }

                sanitizedAction = sanitizeAction(action, state);
                console.log("sanitized bot action:", sanitizedAction);
            }
            catch (err) {
                // e.g. the page layout changed and the cards can't be parsed
                console.error("can't read the game state, will check or fold:", err);
                sanitizedAction = { type: "check_or_fold" };
            }

            try {
                performAction(sanitizedAction, scheduleNextLoop);
            }
            catch (err) {
                // e.g. a button is missing from the page: skip this attempt but keep the loop alive
                console.error("can't perform action:", err);
                scheduleNextLoop();
            }
        }
        else {
            scheduleNextLoop();
        }

        showHandIfChosen();
    }

    botLoop();
}

function showHandIfChosen() {
    const button = getShowHandButton();
    if (showHandDecider.shouldClick(button !== null, showHandPercent))
        button?.click();
}

function stopBotLoop() {
    botRunning = false;
    loopGeneration++;
    clearTimeout(botLoopTimeout);
    botLoopTimeout = undefined;
}

chrome.runtime.onMessage.addListener((message: ChromeMessage, sender, callback) => {
    switch (message.type) {
        case "start_bot":
            startBotLoop();
            break;
        case "kill_bot":
            stopBotLoop();
            break;
        case "set_bot":
            if (isBotId(message.botId))
                setBotId(message.botId);
            break;
        case "set_hide_cards":
            setCardsHidden(message.hide);
            break;
        case "set_show_hand_percent":
            showHandPercent = clampShowHandPercent(message.percent);
            saveShowHandPercent(showHandPercent);
            break;
        case "get_bot_status":
            const response: BotStatusResponse = {
                status: botRunning ? "playing" : "off",
                botId,
                hideCards: areCardsHidden(),
                showHandPercent,
            };
            callback(response);
            break;
    }
});
