/**
 * The bots selectable from the extension popup.
 *
 * This file holds only names, not logic, so the popup can import it
 * without bundling the whole AI code. The logic is wired in ai/ai.ts
 */
export const Bots: { id: BotId, name: string }[] = [
    { id: "ifThenElse", name: "IfThenElse" },
    { id: "monteClaudio", name: "MonteClaudio" },
];

export const DefaultBotId: BotId = "ifThenElse";

export function isBotId(value: unknown): value is BotId {
    return Bots.some(bot => bot.id === value);
}

export function getBotName(id: BotId) {
    return Bots.find(bot => bot.id === id)?.name ?? id;
}
