/**
 * Offline simulator entry point: plays bots against each other and prints their win rates.
 *
 * Run it with `npm run simulate` (also from the IDE npm panel). It takes no arguments:
 * every setting is in simulatorConfig.ts.
 */
import { formatReport, runSimulation } from "./simulation";
import { SimulatorConfig } from "./simulatorConfig";

const result = runSimulation(SimulatorConfig);
console.log(formatReport(result, SimulatorConfig));
