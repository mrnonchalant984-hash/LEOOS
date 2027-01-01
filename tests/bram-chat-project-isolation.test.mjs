import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const widget = readFileSync("components/LEOWidget.tsx", "utf8");
const preview = readFileSync("components/BramWorkspacePreview.tsx", "utf8");
const route = readFileSync("app/api/chat/route.ts", "utf8");

test("New Chat clears project state and removes stale project URL selection", () => {
  const start = widget.slice(widget.indexOf("async function startNewChat"), widget.indexOf("async function token"));
  assert.match(start, /setWorkProject\(null\)/);
  assert.match(start, /setWorkManifest\(null\)/);
  assert.match(start, /setProjectChecklist\(null\)/);
  assert.match(start, /searchParams\.delete\(["']project_id["']\)/);
});

test("chat requests explicitly send a nullable project binding", () => {
  assert.match(widget, /project_id:\s*workProject\?\.id\s*\|\|\s*null/);
});

test("workspace preview is remounted per project and has a clean empty state", () => {
  assert.match(widget, /BramWorkspacePreview key=\{workProject\.id\}/);
  assert.match(widget, /No project in this session yet/);
  assert.match(preview, /setPreview\(null\)/);
  assert.match(preview, /setWorkspaceFiles\(\{\}\)/);
});

test("routine project context uses a compact file tree and source is retrieved on demand", () => {
  assert.match(route, /Selected project file tree \(paths only; source not loaded\)/);
  assert.match(route, /if \(!asksForSource\)/);
  assert.match(route, /retrieveProjectContext\([^;]+, 4\)/);
  assert.match(route, /const boundedSystem = system\.slice\(0, Math\.min\(42_000/);
  assert.match(route, /content: boundedSystem/);
});
