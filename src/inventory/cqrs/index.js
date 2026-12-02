import { CommandBus, COMMANDS, QueryBus, QUERIES } from './bus.js';
import { registerCatalogCommands } from './commands/catalog-commands.js';
import { registerMaintenanceCommands } from './commands/maintenance-commands.js';
import { registerUnitCommands } from './commands/unit-commands.js';
import { registerCatalogQueries } from './queries/catalog-queries.js';
import { registerMaintenanceQueries } from './queries/maintenance-queries.js';
import { registerUnitHistoryQueries } from './queries/unit-history-queries.js';

export { COMMANDS, QUERIES };

export function createInventoryModule(repository, clock = () => new Date()) {
  const commandBus = new CommandBus();
  const queryBus = new QueryBus();

  // Write side — Commands
  registerCatalogCommands(commandBus, repository, clock);
  registerUnitCommands(commandBus, repository, clock);
  registerMaintenanceCommands(commandBus, repository, clock);

  // Read side — Queries & Projections
  registerCatalogQueries(queryBus, repository);
  registerMaintenanceQueries(queryBus, repository);
  registerUnitHistoryQueries(queryBus, repository);

  return {
    commandBus,
    queryBus,
    COMMANDS,
    QUERIES,
  };
}
