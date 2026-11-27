# Overview

This is poker bot implemented for https://www.pokernow.com/ as a chrome extension.

If you are reading on GitHub you are already seeing the formatted pretty version of this readme.
If you are working on Visual Studio Code you can press CTRL+SHIFT+V to get the same visualization.
Otherwise you can paste the contents into https://markdownlivepreview.com/

To use the poker bot:

* you first need to build it (instructions follow in the next sections)

* add the build as a chrome extension

* run the bot in the browser by clicking on the extension icon in chrome and then on the "start bot" button

* if you want to run many bots, you will need to use something [like this](https://chrome.google.com/webstore/detail/sessionbox-multi-login-to/megbklhjamjbcafknkgmokldgolkdfig)

* to play at the same table as the bot without seeing its hand, tick "hide bot cards" in the popup:
  its hole cards and hand rank are covered on screen, but the bot still reads them.
  The browser console still logs the state with the cards, so keep the bot tab's devtools closed

* the "show hand chance" slider in the popup sets how often the bot shows its hand when PokerNow
  offers to (5% by default). Showing every time lets other players learn how the bot plays

If you want to edit the code to make your own bot, see the detailed instructions at the end of this readme.
TL;DR implement the `getAction` function in `src/ai/ai.ts`.


# Build

You need node js to build the extension. I used version v14.18.1, I don't know if it works with any other version.

After downloading and installing node js, open a terminal in the root of the project.

Run this command to install dependencies:
```
npm i
```

The `i` in the command stands for install. You need only run this once.


To build, execute this command in the root folder of this project:
```
npm run build
```

You need to run this command every time you edit the code.

You can find the build output in the `/dist` folder under the root of the project.


# Tests

Unit tests use [Vitest](https://vitest.dev/) and live next to the code they test, in `*.test.ts` files.
They run in node, outside the browser, so only code that does not touch the page can be tested.

To run them:
```
npm test
```


# Simulator

The simulator plays bots against each other outside the browser, thousands of hands in seconds,
and prints each bot's win rate in big blinds per 100 hands (bb/100) with a 95% confidence range.
Use it to check whether a change to a bot actually makes it stronger.

```
npm run simulate
```

All settings are in `src/simulator/simulatorConfig.ts`: who sits at the table, how many deals, blinds, seed...
Besides the extension bots, there are simple yardstick bots (`alwaysCall`, `checkFold`, `random`)
and three opponents that play like common kinds of human players (`src/simulator/styleBots.ts`):

* `tag`: tight-aggressive, plays few hands and bets them hard, the standard solid player
* `fish`: loose-passive, plays many hands and calls with any pair or draw, the typical casual player
* `maniac`: loose-aggressive, raises and bluffs a lot, punishes bots that fold too much

The default table mixes them with both extension bots. A bot should beat this table, not only the
yardstick bots: almost any strategy beats those.

Every hand starts from the same stacks, and in duplicate mode (on by default) each deal is replayed
with the bots rotated through the seats, so every bot plays every set of cards and the luck mostly cancels out.


# Add extension to chrome

Follow this video from 4:26 to 5:00
https://www.youtube.com/watch?v=0n809nd4Zu4&t=4m26s

Note that you need to select the `/dist` folder, not the project root!


# Implementing your own bot

I suggest you create a folder for you code under `src/ai` like I did for the if-then-else bot.

In your code you need to implement a `getAction(state: State): Action` function.

Then register it so it shows up in the bot dropdown of the extension popup:
* add an id for it to the `BotId` type in `src/types.d.ts`
* add its id and display name to `Bots` in `src/bots.ts`
* map its id to your function in `botActions` in `src/ai/ai.ts`

The bot selected in the popup is remembered per browser tab, so different tabs can run different bots.

In `src/ai/aiUtils.ts` you can find functions for common logic such as:
* what pairs are there in this list of cards?
* is there an open ended straight draw in this list?
* what's the highest card in this list?

In `src/ai/probabilisticAction.ts` you find utilities for randomly weighted actions.

The code checks every half second if it's the bot's turn in `src/main.ts` and when it is the `getAction` function is called.

If `getAction` throws an exception or returns a nonsensical action, the bot will check or fold.

If you need to do or read something on the web page that I didn't code already, you should write a function in `src/ui.ts`, which contains all code interacting with the page.
Typically you will call `document.querySelector(...)` with a css selector to get a dom element and do something with it.

If you want to edit the popup that opens when you click the extension icon look into `src/pages`.

Note that the extension only runs when you're on `https://www.pokernow.com`.
If you need to run it somewhere else you need to edit `public/manifest.json` and change the following line to fit your use case:
```
"matches": ["https://www.pokernow.com/*"],
```

To enable the extension everywhere simply use:
```
"matches": ["<all_urls>"],
```

## Apply code changes to the extension

Whenever you edit any code you need to:
* (optional) increase the version in `public/manifest.json`
* rebuild the extension
* reload the extension in the browser
* refresh the pokernow page
* restart the bot

I recommend you always increase the version because this is logged in the browser console when the extension is loaded (look for "pokerbot vX.Y") and lets you easily make sure that you succesfully updated the bot.
Otherwise you might risk running an older version without realizing it.

# Debugging

This is basic js stuff: when you `console.log` something remember that chrome will let you thoroughly inspect any object you pass.

This means that if you do something like:
```
console.log("some message", {
    someField: {
        someNestedField: ...
    },
    someOtherField: ...
});
```
You will be able to see all (nested) fields in the console.

By default my code will log the state of the game, some stats, the action it gets as output of the `getAction` function and the sanitized action.

If you need to debug line by line with the chrome debugger, look for any line logged by the bot. At the right border you will find a clickable link like `main.js:1234`. This will take you to line `1234` of the build output javascript. Here you can place any breakpoint you need.

The build output is largely 1:1 with respect to the typescript source, it's not obfuscated or uglyfied, so you should have no trouble following it.

Unfortunately I have not found a way to debug on the original source, despite a sourcemap being generated in the webpack config. If you do, tell me!
