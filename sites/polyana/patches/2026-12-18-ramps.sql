-- Додає пандуси П-1 і П-2 у робочу базу Поляни, де графік уже ведеться.
-- Запуск: node scripts/site.mjs patch polyana sites/polyana/patches/2026-12-18-ramps.sql
-- Повторний запуск нічого не змінює. Рядки стають у кінець графіка; дати
-- додаток перерахує від плити підлоги на відм. -4.200 (polyana-003).
-- Нічого не додається, якщо в базі немає polyana-001 або polyana-003.
UPDATE schedule_meta
SET revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE id = 1
  AND NOT EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-021')
  AND (SELECT COUNT(*) FROM schedule_items WHERE id IN ('polyana-001', 'polyana-003')) = 2;
INSERT INTO schedule_items
  (id, position, section, sheet_number, title, start_mode, start_date, duration_days, assignee, status, created_at, updated_at)
SELECT 'polyana-021', MAX(position) + 1, 'КЗ', MAX(sheet_number) + 1, 'Пандус П-1. Підпірні стіни', 'dependencies', '2026-12-23', 5, 'Іван', 'planned',
  strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
FROM schedule_items
WHERE NOT EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-021')
  AND (SELECT COUNT(*) FROM schedule_items WHERE id IN ('polyana-001', 'polyana-003')) = 2
HAVING COUNT(*) > 0;
INSERT INTO schedule_items
  (id, position, section, sheet_number, title, start_mode, start_date, duration_days, assignee, status, created_at, updated_at)
SELECT 'polyana-022', MAX(position) + 1, 'КЗ', MAX(sheet_number) + 1, 'Пандус П-1. Плита пандуса', 'dependencies', '2026-12-30', 4, 'Іван', 'planned',
  strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
FROM schedule_items
WHERE NOT EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-022')
  AND (SELECT COUNT(*) FROM schedule_items WHERE id IN ('polyana-001', 'polyana-003')) = 2
HAVING COUNT(*) > 0;
INSERT INTO schedule_items
  (id, position, section, sheet_number, title, start_mode, start_date, duration_days, assignee, status, created_at, updated_at)
SELECT 'polyana-023', MAX(position) + 1, 'КЗ', MAX(sheet_number) + 1, 'Пандус П-2. Підпірні стіни', 'dependencies', '2027-01-05', 5, 'Іван', 'planned',
  strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
FROM schedule_items
WHERE NOT EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-023')
  AND (SELECT COUNT(*) FROM schedule_items WHERE id IN ('polyana-001', 'polyana-003')) = 2
HAVING COUNT(*) > 0;
INSERT INTO schedule_items
  (id, position, section, sheet_number, title, start_mode, start_date, duration_days, assignee, status, created_at, updated_at)
SELECT 'polyana-024', MAX(position) + 1, 'КЗ', MAX(sheet_number) + 1, 'Пандус П-2. Плита пандуса', 'dependencies', '2027-01-12', 4, 'Іван', 'planned',
  strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
FROM schedule_items
WHERE NOT EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-024')
  AND (SELECT COUNT(*) FROM schedule_items WHERE id IN ('polyana-001', 'polyana-003')) = 2
HAVING COUNT(*) > 0;
INSERT OR IGNORE INTO item_dependencies (item_id, predecessor_id)
SELECT 'polyana-021', 'polyana-001'
WHERE EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-021')
  AND EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-001');
INSERT OR IGNORE INTO item_dependencies (item_id, predecessor_id)
SELECT 'polyana-021', 'polyana-003'
WHERE EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-021')
  AND EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-003');
INSERT OR IGNORE INTO item_dependencies (item_id, predecessor_id)
SELECT 'polyana-022', 'polyana-021'
WHERE EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-022')
  AND EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-021');
INSERT OR IGNORE INTO item_dependencies (item_id, predecessor_id)
SELECT 'polyana-023', 'polyana-022'
WHERE EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-023')
  AND EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-022');
INSERT OR IGNORE INTO item_dependencies (item_id, predecessor_id)
SELECT 'polyana-024', 'polyana-023'
WHERE EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-024')
  AND EXISTS (SELECT 1 FROM schedule_items WHERE id = 'polyana-023');
