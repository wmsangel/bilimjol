import { test, expect, type ConsoleMessage, type Page } from "@playwright/test";

const PAGES = ["/ru", "/ru/subscribe", "/ru/play"] as const;

/** Third-party noise we ignore (analytics, paddle, chrome extensions, etc.). */
function isIgnoredConsole(msg: ConsoleMessage): boolean {
  const text = msg.text();
  const loc = msg.location().url || "";
  if (/paddle|google-analytics|googletagmanager|doubleclick|facebook|hotjar|yandex/i.test(loc)) {
    return true;
  }
  if (/Download the React DevTools|third-party|Non-Error promise rejection/i.test(text)) {
    return true;
  }
  return false;
}

function isCspOrUnhandled(text: string): boolean {
  return (
    /Content Security Policy|Refused to (execute|load|connect|frame|display)/i.test(text) ||
    /Uncaught|Unhandled/i.test(text)
  );
}

async function collectProblems(page: Page, path: string) {
  const problems: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    if (isIgnoredConsole(msg)) return;
    const text = msg.text();
    if (isCspOrUnhandled(text)) problems.push(`console: ${text}`);
  });

  page.on("pageerror", (err) => {
    problems.push(`pageerror: ${err.message}`);
  });

  await page.goto(path, { waitUntil: "networkidle" });
  // Let late hydration / analytics settle briefly.
  await page.waitForTimeout(1500);
  return problems;
}

for (const path of PAGES) {
  test(`no CSP / unhandled exceptions on ${path}`, async ({ page }) => {
    const problems = await collectProblems(page, path);
    expect(problems, problems.join("\n")).toEqual([]);
  });
}
