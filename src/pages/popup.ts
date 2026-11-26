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

const hideCardsCheckbox = document.getElementById("hide-cards") as HTMLInputElement;
const showHandSlider = document.getElementById("show-hand-percent") as HTMLInputElement;
const showHandValue = document.getElementById("show-hand-percent-value")!;

// the controls show the tab's settings, but only until the user touches them
let botSelectInitialized = false;
let hideCardsInitialized = false;
let showHandInitialized = false;

function showHandSliderValue(percent: number) {
    showHandSlider.value = String(percent);
    showHandValue.textContent = `${percent}%`;
}

botSelect.addEventListener("change", () => {
    if (isBotId(botSelect.value))
        sendMessage({ type: "set_bot", botId: botSelect.value });
});

hideCardsCheckbox.addEventListener("change", () => {
    hideCardsInitialized = true;
    sendMessage({ type: "set_hide_cards", hide: hideCardsCheckbox.checked });
});

// the label follows the drag, the tab gets the value on release
showHandSlider.addEventListener("input", () => {
    showHandInitialized = true;
    showHandValue.textContent = `${showHandSlider.value}%`;
});

showHandSlider.addEventListener("change", () => {
    showHandInitialized = true;
    sendMessage({ type: "set_show_hand_percent", percent: Number(showHandSlider.value) });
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
            hideCardsCheckbox.disabled = true;
            showHandSlider.disabled = true;
            return;
        }

        statusElement.textContent = response.status;
        botSelect.disabled = false;
        hideCardsCheckbox.disabled = false;
        showHandSlider.disabled = false;

        if (!botSelectInitialized) {
            botSelect.value = response.botId;
            botSelectInitialized = true;
        }

        if (!hideCardsInitialized) {
            hideCardsCheckbox.checked = response.hideCards;
            hideCardsInitialized = true;
        }

        if (!showHandInitialized) {
            showHandSliderValue(response.showHandPercent);
            showHandInitialized = true;
        }
    });
}

uiLoop();
setInterval(uiLoop, 500);
