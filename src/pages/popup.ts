import { Bots, isBotId } from "../bots";

function sendMessage(message: ChromeMessage, callback?: (response: any) => void) {
    chrome.tabs.query({currentWindow: true, active: true}, tabs => {
        const currentTabID = tabs.length === 0 ? 0 : tabs[0].id!;
        chrome.tabs.sendMessage(currentTabID, message, response => {
            // set when the tab has no bot listening, e.g. not a pokernow page or not refreshed
            // after (re)loading the extension. Reading it keeps chrome from logging an error
            if (chrome.runtime.lastError)
                response = undefined;

            callback?.(response);
        });
    });
}

const botSelect = document.getElementById("bot-select") as HTMLSelectElement;

for (const bot of Bots) {
    const option = document.createElement("option");
    option.value = bot.id;
    option.textContent = bot.name;
    botSelect.appendChild(option);
}

// the select shows the bot running in the tab, but only until the user touches it
let botSelectInitialized = false;

botSelect.addEventListener("change", () => {
    if (isBotId(botSelect.value))
        sendMessage({ type: "set_bot", botId: botSelect.value });
});

document.getElementById("start-bot")?.addEventListener("click", () => {
    sendMessage({ type: "start_bot" });
});

document.getElementById("kill-bot")?.addEventListener("click", () => {
    sendMessage({ type: "kill_bot" });
});

function uiLoop() {
    sendMessage({ type: "get_bot_status" }, (response?: BotStatusResponse) => {
        const statusElement = document.getElementById("bot-status")!;

        if (!response) {
            statusElement.textContent = "not connected (refresh the pokernow page)";
            botSelect.disabled = true;
            return;
        }

        statusElement.textContent = response.status;
        botSelect.disabled = false;

        if (!botSelectInitialized) {
            botSelect.value = response.botId;
            botSelectInitialized = true;
        }
    });
}

uiLoop();
setInterval(uiLoop, 500);
