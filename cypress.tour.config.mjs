import { defineConfig } from "cypress";
import base from "./cypress.config.mjs";

// The tour anchor check. Its own support file leaves the emulators alone, so it
// can run against the everyday ./dev-new.sh stack without wiping its data.
export default defineConfig({
  ...base,
  e2e: {
    ...base.e2e,
    specPattern: "cypress/tour/**/*.cy.ts",
    excludeSpecPattern: [],
    supportFile: "cypress/support/tour.ts",
    retries: { runMode: 0, openMode: 0 },
  },
});
