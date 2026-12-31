SET NAMES utf8mb4;

-- 存量库仅补齐攀岩。按名称关联，保留已有编号、颜色和记录。
START TRANSACTION;

INSERT INTO body_parts (name, color)
SELECT '攀岩', '#127C71'
FROM (SELECT 1 AS seed) AS source_row
LEFT JOIN body_parts AS existing ON existing.name = '攀岩'
WHERE existing.id IS NULL;

-- 兼容需要选择动作的旧版小程序，攀岩只对应一个同名选项。
INSERT INTO exercises (name, body_part_id)
SELECT p.name, p.id
FROM body_parts AS p
LEFT JOIN exercises AS e ON e.body_part_id = p.id AND e.name = p.name
WHERE p.name = '攀岩' AND e.id IS NULL;

COMMIT;
