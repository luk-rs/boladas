import { chromium } from "playwright";
import { mkdirSync, readFileSync, existsSync } from "node:fs";

mkdirSync(".screenshots", { recursive: true });

function readLocalEnvValue(key) {
  if (!existsSync("apps/boladas/.env")) return null;
  const content = readFileSync("apps/boladas/.env", "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    if (trimmed.slice(0, idx).trim() === key) {
      return trimmed.slice(idx + 1).trim();
    }
  }
  return null;
}

const ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  readLocalEnvValue("VITE_SUPABASE_ANON_KEY") ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  readLocalEnvValue("VITE_SUPABASE_URL") ||
  "http://localhost:54321";

const APP_URL = process.env.APP_URL || "http://localhost:5173";

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function getAuthSession(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ANON_KEY,
    },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    throw new Error(`Failed to authenticate: ${res.status} ${await res.text()}`);
  }

  return await res.json();
}

async function run() {
  console.log("🔑 Authenticating gestor@boladas.pt against local Supabase...");
  const session = await getAuthSession("gestor@boladas.pt", "boladas123");

  const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const browser = await chromium.launch({
    ...(existsSync(chromePath) ? { executablePath: chromePath } : {}),
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 450, height: 850 },
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err));
  });

  await page.addInitScript((sess) => {
    const raw = JSON.stringify(sess);
    localStorage.setItem("sb-localhost-auth-token", raw);
    localStorage.setItem("sb-127-auth-token", raw);
  }, session);

  // 1. Verify /stats is enabled in RadialMenu and navigates to /stats
  console.log("📊 Testing RadialMenu -> /stats page...");
  await page.goto(`${APP_URL}/profile`, { waitUntil: "networkidle" });
  const menuBtn = page.getByRole("button", { name: "Abrir menu" });
  await menuBtn.waitFor({ state: "visible", timeout: 10000 });
  await menuBtn.click();
  const statsMenuItem = page.getByRole("button", { name: "Estatísticas" });
  await statsMenuItem.waitFor({ state: "visible", timeout: 5000 });
  assert(!(await statsMenuItem.isDisabled()), "Stats menu item must not be disabled");
  await statsMenuItem.click();
  await page.waitForURL("**/stats", { timeout: 10000 });
  await page.waitForSelector("text=Melhores Marcadores", { timeout: 10000 });
  await page.waitForTimeout(400);

  const statsText = (await page.locator("main").textContent()) ?? "";
  assert(statsText.includes("Jogos concluídos"), `Missing Jogos concluídos KPI in: ${statsText.slice(0, 300)}`);
  assert(statsText.includes("30"), "Expected 30 total goals");
  assert(statsText.includes("10.0"), "Expected 10.0 average goals per game");
  assert(statsText.includes("57m 20s"), "Expected 57m 20s average duration");
  assert(statsText.includes("Camisolas vs Coletes"), "Missing Camisolas vs Coletes comparison");
  assert(statsText.includes("Bernardo Jogador"), "Missing top scorer Bernardo Jogador");
  assert(statsText.includes("Tiago Gestor"), "Missing Tiago Gestor in scorers");
  assert(statsText.includes("Tu"), "Missing Tu highlight on current user");
  assert(statsText.includes("1 autogolo"), "Missing own goal note");

  // Verify Miguel Lourenço has 1 goal in Melhores Marcadores (own goal in Game 3 excluded)
  const miguelRow = page
    .locator("main div.divide-y > div")
    .filter({ hasText: "Miguel Lourenço" })
    .first();
  const miguelGoalsText = ((await miguelRow.locator("span").last().textContent()) ?? "").trim();
  assert(
    miguelGoalsText === "1",
    `Expected Miguel Lourenço to have 1 goal (own goal excluded), got: "${miguelGoalsText}"`,
  );

  await page.screenshot({ path: ".screenshots/stats-live.png", fullPage: true });
  console.log("📸 Captured .screenshots/stats-live.png");

  // 2. Switch to Team 2 (Veteranos de Domingo) to verify multi-team selector & empty state
  const team2Btn = page.getByRole("button", { name: "Veteranos de Domingo" });
  await team2Btn.click();
  await page.waitForSelector("text=Ainda sem jogos concluídos", { timeout: 10000 });
  await page.screenshot({ path: ".screenshots/stats-empty-team2.png" });
  console.log("📸 Captured .screenshots/stats-empty-team2.png");

  // Switch back to Team 1
  await page.getByRole("button", { name: "Futebolada das Terças" }).click();
  await page.waitForSelector("text=Melhores Marcadores", { timeout: 10000 });

  // 3. Verify /profile real Golos/J and Golos Eq.
  console.log("👤 Testing /profile real goal metrics...");
  await page.goto(`${APP_URL}/profile`, { waitUntil: "networkidle" });
  await page.waitForSelector("text=Golos/J", { timeout: 10000 });
  await page.waitForTimeout(500);

  const profileText = (await page.locator("main").textContent()) ?? "";
  assert(profileText.includes("Golos/J"), "Missing Golos/J label");
  assert(profileText.includes("Golos Eq."), "Missing Golos Eq. label");
  assert(profileText.includes("1.00"), "Expected 1.00 Golos/J for gestor");
  assert(profileText.includes("5.33"), "Expected 5.33 Golos Eq. for gestor");

  await page.screenshot({ path: ".screenshots/profile-real-goals.png" });
  console.log("📸 Captured .screenshots/profile-real-goals.png");

  // 4. Verify /games/new/:convocationId real team metrics & shuffle recalculation
  console.log("⚽ Testing /games/new/c1111111-1111-1111-1111-111111111111...");
  await page.goto(`${APP_URL}/games/new/c1111111-1111-1111-1111-111111111111`, {
    waitUntil: "networkidle",
  });
  await page.waitForSelector("text=Sortear", { timeout: 10000 });
  await page.waitForTimeout(500);

  const beforeFormText = (await page.locator("main").textContent()) ?? "";
  assert(beforeFormText.includes("Camisolas"), "Missing Camisolas column");
  assert(beforeFormText.includes("Coletes"), "Missing Coletes column");

  await page.getByRole("button", { name: /Sortear/i }).click();
  await page.waitForTimeout(400);
  const afterFormText = (await page.locator("main").textContent()) ?? "";
  assert(afterFormText.includes("Equipas baralhadas"), "Shuffle confirmation message missing");

  assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join(" | ")}`);
  assert(pageErrors.length === 0, `Page errors: ${pageErrors.join(" | ")}`);

  await browser.close();
  console.log("✅ All live stats, profile, and game-form checks passed!");
}

run().catch((err) => {
  console.error("❌ Live stats test failed:", err);
  process.exit(1);
});
