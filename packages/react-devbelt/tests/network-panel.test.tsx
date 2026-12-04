// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, test, vi } from "vitest";

import { clearNetworkLog, installNetworkLog } from "../src/plugins/network/log";
import { NetworkPanel } from "../src/plugins/network/panel";

// Installed once: the log patches `fetch` a single time per window.
beforeAll(() => {
  window.fetch = vi.fn(async () => new Response("{}", { status: 200 }));
  installNetworkLog();
});
afterEach(() => {
  cleanup();
  clearNetworkLog();
});

const request = (path: string) => act(async () => void (await window.fetch(path)));
const selected = () => screen.getByRole("option", { selected: true });

test("the detail follows the newest request until the person picks one", async () => {
  render(<NetworkPanel />);
  await request("/api/first");
  await request("/api/second");
  expect(selected().textContent).toContain("/api/second");

  fireEvent.click(screen.getByRole("option", { name: /first/ }));
  await request("/api/third");
  expect(selected().textContent).toContain("/api/first");
});

test("touching the detail keeps it on the same request", async () => {
  render(<NetworkPanel />);
  await request("/api/first");
  fireEvent.pointerDown(screen.getByRole("tab", { name: "Headers" }));
  await request("/api/second");
  expect(selected().textContent).toContain("/api/first");
});
