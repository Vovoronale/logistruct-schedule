// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { recalculateSchedule } from "../src/lib/dependencies";
import type { ScheduleItem } from "../src/types";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");

const RAMP_IDS = ["polyana-021", "polyana-022", "polyana-023", "polyana-024"];
const seed = readFileSync("sites/polyana/seed.sql", "utf8");
const patch = readFileSync("sites/polyana/patches/2026-12-18-ramps.sql", "utf8");
const holidays = new Set<string>(JSON.parse(readFileSync("public/holidays.json", "utf8")));

function migratedDatabase() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const file of readdirSync("migrations").sort()) {
    db.exec(readFileSync(`migrations/${file}`, "utf8"));
  }
  return db;
}

// The live database was seeded before the ramps were added to seed.sql.
const seedWithoutRamps = seed
  .split("\n")
  .filter((line) => !RAMP_IDS.some((id) => line.includes(`'${id}'`)))
  .join("\n");

type Row = Record<string, string | number | null>;

function loadItems(db: InstanceType<typeof DatabaseSync>): ScheduleItem[] {
  const rows = db.prepare("SELECT * FROM schedule_items ORDER BY position").all() as Row[];
  const deps = db.prepare("SELECT * FROM item_dependencies").all() as Row[];
  return rows.map((row) => ({
    id: String(row.id),
    position: Number(row.position),
    section: String(row.section),
    sheetNumber: Number(row.sheet_number),
    title: String(row.title),
    startMode: row.start_mode as ScheduleItem["startMode"],
    startDate: row.start_date as string | null,
    durationDays: row.duration_days as number | null,
    predecessorIds: deps
      .filter((dep) => dep.item_id === row.id)
      .map((dep) => String(dep.predecessor_id))
      .sort(),
    assignee: row.assignee as string | null,
    status: row.status as ScheduleItem["status"],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }));
}

function revision(db: InstanceType<typeof DatabaseSync>): number {
  return Number((db.prepare("SELECT revision FROM schedule_meta").get() as Row).revision);
}

describe("Polyana ramps", () => {
  it("are in a fresh seed after the floor slab, with dates the app would compute", () => {
    const db = migratedDatabase();
    db.exec(seed);
    const items = loadItems(db);
    const ramps = items.filter((item) => RAMP_IDS.includes(item.id));

    expect(items).toHaveLength(24);
    expect(ramps.map((item) => item.title)).toEqual([
      "Пандус П-1. Підпірні стіни",
      "Пандус П-1. Плита пандуса",
      "Пандус П-2. Підпірні стіни",
      "Пандус П-2. Плита пандуса",
    ]);
    expect(ramps[0].predecessorIds).toEqual(["polyana-001", "polyana-003"]);
    expect(recalculateSchedule(items, holidays, "2026-12-18")).toEqual(items);
  });

  it("are appended once by the live-database patch", () => {
    const db = migratedDatabase();
    db.exec(seedWithoutRamps);
    const before = revision(db);

    db.exec(patch);
    const items = loadItems(db);
    expect(items.slice(-4).map((item) => [item.id, item.position, item.sheetNumber])).toEqual([
      ["polyana-021", 21, 21],
      ["polyana-022", 22, 22],
      ["polyana-023", 23, 23],
      ["polyana-024", 24, 24],
    ]);
    expect(revision(db)).toBe(before + 1);
    expect(recalculateSchedule(items, holidays, "2026-12-18")).toEqual(items);

    db.exec(patch);
    expect(loadItems(db)).toEqual(items);
    expect(revision(db)).toBe(before + 1);
  });

  it("adds nothing when the slab it depends on was removed", () => {
    const db = migratedDatabase();
    db.exec(seedWithoutRamps);
    db.exec("DELETE FROM schedule_items WHERE id = 'polyana-003'");
    const before = revision(db);

    db.exec(patch);
    expect(loadItems(db)).toHaveLength(19);
    expect(revision(db)).toBe(before);
  });
});
