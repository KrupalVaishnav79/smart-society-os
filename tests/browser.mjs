import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(6000);
  await p.goto("http://127.0.0.1:3000");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const fill = (name, value) => p.locator("[name=" + name + "]").fill(value);
  await click("Register a society");
  await fill("society", "River Gardens");
  await fill("setup", "local-development");
  await fill("email", randomUUID() + "@example.com");
  await fill("password", randomUUID());
  await click("Create society");
  await fill("label", "A-204");
  await fill("detail", "Two bedrooms");
  await click("Add record");
  await p.getByText("A-204").waitFor();
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.setViewportSize({ width: 1280, height: 900 });
  await click("Notices");
  await fill("label", "Lift inspection");
  await fill("detail", "Monday morning");
  await click("Publish");
  await p.getByText("Monday morning").waitFor();
  await click("Activity");
  await p.getByText("Signed in").waitFor();
  await click("Sign out");
  await p.getByText("Welcome back").waitFor();
  console.log("Browser workflow passed");
} finally {
  await browser.close();
}
