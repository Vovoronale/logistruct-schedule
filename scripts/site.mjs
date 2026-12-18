/* global console, process */
// Builds and runs a separate copy of the schedule site for another object
// (sites/<name>/site.json). Each copy has its own Pages project and its own D1
// database, and the build contains only that object's name, so people with the
// link to one site never see another.
//
//   node scripts/site.mjs local <name>    local copy on http://127.0.0.1:8789
//   node scripts/site.mjs create <name>   create the Pages project and D1 database
//   node scripts/site.mjs seed <name>     migrations + sites/<name>/seed.sql (remote)
//   node scripts/site.mjs deploy <name>   build and publish
//   node scripts/site.mjs patch <name> <file.sql> [--local]
//                                         run a one-off SQL change from
//                                         sites/<name>/patches on the live database
//   node scripts/site.mjs set-password <name> <login> [--local]
//                                         create an editor login or change its
//                                         password (asked in the terminal)
import { spawnSync } from "node:child_process";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MAIN_DATABASE = "logistruct-schedule-db";
const MAIN_PROJECT = "logistruct-schedule";
const WRANGLER = resolve(ROOT, "node_modules", "wrangler", "bin", "wrangler.js");

const [command, name, ...rest] = process.argv.slice(2);
if (!command || !name || !/^[a-z0-9-]+$/.test(name)) {
  console.error("Usage: node scripts/site.mjs <local|create|seed|deploy|patch|set-password> <site-name>");
  process.exit(1);
}

const siteDir = resolve(ROOT, "sites", name);
const configPath = join(siteDir, "site.json");
const site = JSON.parse(readFileSync(configPath, "utf8"));
if (site.database === MAIN_DATABASE || site.pagesProject === MAIN_PROJECT) {
  throw new Error("REFUSING_TO_TOUCH_MAIN_SITE");
}

// Staged outside the repository: inside it, wrangler picks up the main site's
// wrangler.jsonc (and the Аквапарк database) from the repository root.
const stage = resolve(tmpdir(), "logistruct-sites", name);
const localState = resolve(ROOT, ".wrangler", `${name}-state`);

function run(cmd, args, { cwd = ROOT, env = {} } = {}) {
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FAILED: ${[cmd, ...args].join(" ")}`);
}

function wrangler(args, cwd = stage) {
  run(process.execPath, [WRANGLER, ...args], { cwd });
}

function requireDatabaseId() {
  if (!site.databaseId) {
    throw new Error(`No databaseId in ${configPath}; run "create" first`);
  }
}

// A self-contained folder whose wrangler.jsonc binds only this site's database.
function stageSite() {
  run(process.execPath, [resolve(ROOT, "node_modules", "typescript", "bin", "tsc"), "-b"]);
  run(process.execPath, [resolve(ROOT, "node_modules", "vite", "bin", "vite.js"), "build", "--outDir", join(stage, "dist"), "--emptyOutDir"], {
    env: {
      VITE_OBJECT_NAME: site.objectName,
      VITE_HIDE_COMPANY: site.hideCompany ? "1" : "",
    },
  });
  const notTest = (src) => !/\.test\.tsx?$/.test(src);
  for (const folder of ["functions", "src"]) {
    rmSync(join(stage, folder), { recursive: true, force: true });
    cpSync(resolve(ROOT, folder), join(stage, folder), { recursive: true, filter: notTest });
  }
  writeStageConfig();
}

function writeStageConfig() {
  rmSync(join(stage, "migrations"), { recursive: true, force: true });
  cpSync(resolve(ROOT, "migrations"), join(stage, "migrations"), { recursive: true });
  writeFileSync(
    join(stage, "wrangler.jsonc"),
    JSON.stringify({
      name: site.pagesProject,
      pages_build_output_dir: "./dist",
      compatibility_date: "2026-07-03",
      compatibility_flags: ["nodejs_compat"],
      d1_databases: [{
        binding: "DB",
        database_name: site.database,
        database_id: site.databaseId || "local-only",
        migrations_dir: "./migrations",
      }],
    }, null, 2),
  );
}

// Same format as functions/lib/passwords.ts.
function hashPassword(password) {
  const iterations = 100_000;
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, iterations, 32, "sha256");
  return `pbkdf2$${iterations}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

// Reads a password, showing one * per character (Backspace erases, Ctrl+C
// cancels). Pasted text works too. SITE_PASSWORD may supply it instead (used
// for local test logins).
function askPassword(prompt) {
  if (process.env.SITE_PASSWORD) return Promise.resolve(process.env.SITE_PASSWORD);
  process.stdout.write(prompt);
  if (!process.stdin.isTTY) {
    return new Promise((resolvePassword) => {
      const rl = createInterface({ input: process.stdin });
      rl.once("line", (line) => {
        rl.close();
        resolvePassword(line);
      });
    });
  }
  return new Promise((resolvePassword) => {
    let value = "";
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === "\r" || character === "\n") {
          if (!value) continue; // ignore a stray Enter before anything is typed
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolvePassword(value);
          return;
        }
        if (character === "\u0003") {
          process.stdout.write("\n");
          process.exit(130);
        }
        if (character === "\u0008" || character === "\u007f") {
          if (value) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (character < " ") continue;
        value += character;
        process.stdout.write("*");
      }
    };
    stdin.on("data", onData);
  });
}

async function setPassword(login, local) {
  if (!/^[A-Za-z0-9._-]{1,40}$/.test(login ?? "") || login.toLowerCase() === "admin") {
    throw new Error("Login: 1-40 latin letters, digits, dot, dash or underscore (not admin)");
  }
  if (!local) requireDatabaseId();
  let password = "";
  for (;;) {
    password = await askPassword(`Новий пароль для ${login}: `);
    if (password.length < 8) {
      console.log(`Отримано ${password.length} символів, потрібно щонайменше 8. Спробуйте ще раз.`);
      if (process.env.SITE_PASSWORD) process.exit(1);
      continue;
    }
    if (process.env.SITE_PASSWORD || password === await askPassword("Повторіть пароль: ")) break;
    console.log("Паролі не збігаються. Спробуйте ще раз.");
  }
  writeStageConfig();
  const now = new Date().toISOString();
  const sql = `INSERT INTO editors (login, password_hash, created_at, updated_at)
    VALUES ('${login}', '${hashPassword(password)}', '${now}', '${now}')
    ON CONFLICT(login) DO UPDATE SET password_hash = excluded.password_hash, updated_at = excluded.updated_at;`;
  const target = local ? ["--local", "--persist-to", localState] : ["--remote"];
  wrangler(["d1", "migrations", "apply", site.database, ...target]);
  wrangler(["d1", "execute", site.database, ...target, "--command", sql]);
  console.log(`\nЛогін ${login} готовий: ${local ? "локальна копія" : site.pagesProject}.`);
}

mkdirSync(stage, { recursive: true });

if (command === "local") {
  stageSite();
  const fresh = !existsSync(localState);
  wrangler(["d1", "migrations", "apply", site.database, "--local", "--persist-to", localState]);
  if (fresh) wrangler(["d1", "execute", site.database, "--local", "--persist-to", localState, "--file", join(siteDir, "seed.sql")]);
  const devVars = resolve(ROOT, ".dev.vars");
  if (existsSync(devVars)) cpSync(devVars, join(stage, ".dev.vars"));
  wrangler(["pages", "dev", "dist", "--ip", "127.0.0.1", "--port", "8789", "--persist-to", localState]);
} else if (command === "create") {
  wrangler(["pages", "project", "create", site.pagesProject, "--production-branch", "main"]);
  wrangler(["d1", "create", site.database]);
  console.log(`\nCopy the database_id printed above into ${configPath} ("databaseId").`);
} else if (command === "seed") {
  requireDatabaseId();
  stageSite();
  wrangler(["d1", "migrations", "apply", site.database, "--remote"]);
  // The seed wipes the schedule, so it runs only on a database that has not
  // been seeded yet (one that still holds just the migration's demo rows).
  const check = spawnSync(process.execPath, [
    WRANGLER, "d1", "execute", site.database, "--remote", "--json",
    "--command", "SELECT COUNT(*) AS n FROM schedule_items WHERE id NOT LIKE 'drawing-%'",
  ], { cwd: stage, encoding: "utf8" });
  if (check.status !== 0) throw new Error(`Could not inspect ${site.database}: ${check.stderr}`);
  const existing = JSON.parse(check.stdout)[0].results[0].n;
  if (existing > 0) throw new Error(`${site.database} already has its own schedule; seed skipped`);
  wrangler(["d1", "execute", site.database, "--remote", "--file", join(siteDir, "seed.sql")]);
} else if (command === "deploy") {
  requireDatabaseId();
  stageSite();
  wrangler(["pages", "deploy", "dist", "--project-name", site.pagesProject, "--branch", "main"]);
} else if (command === "patch") {
  const file = rest.find((arg) => !arg.startsWith("--"));
  const patchPath = file ? resolve(ROOT, file) : "";
  if (!patchPath.startsWith(join(siteDir, "patches") + "/") || !existsSync(patchPath)) {
    throw new Error(`Give a file from ${join(siteDir, "patches")}`);
  }
  const local = rest.includes("--local");
  if (!local) requireDatabaseId();
  writeStageConfig();
  const target = local ? ["--local", "--persist-to", localState] : ["--remote"];
  wrangler(["d1", "migrations", "apply", site.database, ...target]);
  wrangler(["d1", "execute", site.database, ...target, "--file", patchPath]);
} else if (command === "set-password") {
  await setPassword(rest[0], rest.includes("--local"));
} else {
  throw new Error(`Unknown command ${command}`);
}
