import { getAction } from "./ai/ai";
import { getBigBlindValue, getState, isMyTurn, showHandIfPossible } from "./ui";
import { performAction, sanitizeAction } from "./action";
import { DefaultBotId, getBotName, isBotId } from "./bots";


const timeoutMs = 500;
let botLoopTimeout: ReturnType<typeof setTimeout> | undefined;
let botRunning = false;
let loopGeneration = 0;

// sessionStorage is per tab and survives page refreshes,
// so each tab can run a different bot
const botIdStorageKey = "pokernowBot.botId";
let botId: BotId = loadBotId();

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

            const sanitizedAction = sanitizeAction(action, state);
            console.log("sanitized bot action:", sanitizedAction);

            performAction(sanitizedAction, scheduleNextLoop);
        }
        else {
            scheduleNextLoop();
        }

        showHandIfPossible();
    }

    botLoop();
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
        case "get_bot_status":
            const response: BotStatusResponse = {
                status: botRunning ? "playing" : "off",
                botId,
            };
            callback(response);
            break;
    }
});
