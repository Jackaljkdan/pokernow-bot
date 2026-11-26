/**
 * Hides the bot's hole cards and hand rank on screen, so a human can sit at the same table
 * without seeing them. Only the look changes: the bot reads the cards through textContent,
 * which CSS doesn't affect.
 */

const styleElementId = "pokernow-bot-hide-cards";

// per tab and survives page refreshes, like the selected bot
const storageKey = "pokernowBot.hideCards";

// pokernow draws each card as .card-container > .card-flipper > (.front, .card):
// .front is the back of the card (what opponents' cards show) and .card the face,
// and the container's "flipped" class turns the flipper to show the face.
// Undoing that turn and hiding the face leaves the back showing.
const hideCardsCss = `
.you-player .card-flipper {
    transform: none !important;
    transition: none !important;
}
.you-player .card-flipper .front {
    transform: none !important;
    visibility: visible !important;
}
.you-player .card-flipper .card,
.you-player .card-flipper .card * {
    visibility: hidden !important;
}
.player-hand-message {
    visibility: hidden !important;
}
`;

export function areCardsHidden() {
    return document.getElementById(styleElementId) !== null;
}

export function setCardsHidden(hide: boolean) {
    const existing = document.getElementById(styleElementId);

    if (hide && !existing) {
        const style = document.createElement("style");
        style.id = styleElementId;
        style.textContent = hideCardsCss;
        (document.head ?? document.documentElement).appendChild(style);
    }
    else if (!hide && existing) {
        existing.remove();
    }

    try {
        sessionStorage.setItem(storageKey, hide ? "1" : "0");
    }
    catch (err) {
        console.warn("can't save hide cards setting to session storage", err);
    }
}

export function restoreCardsHidden() {
    try {
        if (sessionStorage.getItem(storageKey) === "1")
            setCardsHidden(true);
    }
    catch (err) {
        console.warn("can't read hide cards setting from session storage", err);
    }
}
