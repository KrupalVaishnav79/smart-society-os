import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(15000);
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
  await click("Security");
  await p.getByText("This session").waitFor();
  await click("Members");
  const member = randomUUID() + "@example.com";
  await fill("email", member);
  await click("Send invitation");
  await p.getByText(member).waitFor();
  const mail = (await readFile(".data/mail.jsonl", "utf8"))
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .find((m) => m.to === member);
  assert.equal(mail.action, "invite");
  await p.getByText(/Invitation pending/).click();
  await p.getByLabel("Publish notices").check();
  await click("Save permissions");
  await p.getByText(/Permissions updated/).waitFor();
  await click("Resend invitation");
  await p.getByText("Invitation sent.").waitFor();
  const fresh = JSON.parse(
    (await readFile(".data/mail.jsonl", "utf8")).trim().split("\n").at(-1),
  );
  await click("Sign out");
  await click("Use email code");
  await fill("code", fresh.code);
  const memberPassword = randomUUID();
  await fill("password", memberPassword);
  await click("Confirm code");
  await p.getByText(/Code accepted/).waitFor();
  await click("Back to sign in");
  await fill("email", member);
  await fill("password", memberPassword);
  await click("Sign in");
  await p.getByText("A-204").waitFor();
  assert.equal(await p.getByText("Add unit").count(), 0);
  await click("Notices");
  await p.getByText("New notice").waitFor();
  await click("Sign out");
  await p.getByText("Welcome back").waitFor();
  console.log("Browser workflow passed");
} finally {
  await browser.close();
}
