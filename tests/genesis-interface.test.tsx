import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";

import GenesisInterface from "../src/app/scene/genesis/GenesisInterface";
import GenesisCore from "../src/app/scene/genesis/GenesisCore";

const code = (path: string) => readFileSync(path, "utf8");

function renderInterface() {
  return renderToStaticMarkup(
    // Mounted the way App.tsx mounts it: inside a router (GenesisInterface navigates).
    <MemoryRouter>
    <GenesisCore>
      <GenesisInterface />
    </GenesisCore>
    </MemoryRouter>,
  );
}

test("GenesisInterface does not render the placeholder overlay UI", () => {
  const markup = renderInterface();

  assert.doesNotMatch(markup, /No conversation yet|Start the living loop/i);
});

test("GenesisInterface renders the unified workspace, not a placeholder", () => {
  const markup = renderInterface();

  // The screen is the one unified workspace (GenesisInterface's own root), not
  // a second shell. The Cosmos home draws around it in the browser; a server
  // render has no DOM for its portals, so the static markup is this root.
  assert.match(markup, /data-workspace="genesis-unified"/, "the unified workspace is the screen");
  assert.doesNotMatch(markup, /No conversation yet|Start the living loop/i);
});

test("GenesisInterface mounts the Cosmos home and the chat with their real controls", () => {
  const ui = code("src/app/scene/genesis/GenesisInterface.tsx");

  // The living scene and the chat box are mounted here, once each: the home is
  // the Cosmos surface, the chat box is the one that rises out of her core.
  assert.match(ui, /import CosmosHome from "\.\/home\/CosmosHome"/);
  assert.match(ui, /<CosmosHome/);
  assert.match(ui, /import CoreChat from "\.\/home\/CoreChat"/);
  assert.match(ui, /<CoreChat \/>/);

  // The home's own controls: the notifications button and the Infinite Library
  // module are real elements, not labels in a placeholder.
  const home = code("src/app/scene/genesis/home/CosmosHome.tsx");
  assert.match(home, /data-lelu-home/);
  assert.match(home, /aria-label=\{`Notifications/);
  const modules = code("src/app/scene/genesis/home/HomeModules.tsx");
  assert.match(modules, /aria-label="Notifications"/);
  assert.match(modules, /aria-label="Infinite Library"/);
  // Visual Studio is accessible through the side panel, not a separate dock destination.
});
