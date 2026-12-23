/// <reference types="cypress" />
import "./commands";

// No emulator reset here, unlike e2e.ts: see cypress.tour.config.mjs.
Cypress.on("uncaught:exception", () => false);
