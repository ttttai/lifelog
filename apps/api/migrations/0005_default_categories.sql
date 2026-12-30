-- 前からあるグループに、最初から用意するカテゴリを入れる。種類ごとに、1つでもあれば入れない。
-- 名前、色、並びは、packages/domainのDEFAULT_CATEGORIESと同じにする。
WITH defaults (kind, sort_order, name, color) AS (
	VALUES
		('expense', 0, '食費', 'green'),
		('expense', 1, '日用品', 'teal'),
		('expense', 2, '住居', 'blue'),
		('expense', 3, '水道光熱', 'amber'),
		('expense', 4, '通信', 'sky'),
		('expense', 5, '交通', 'orange'),
		('expense', 6, '娯楽', 'violet'),
		('expense', 7, '医療', 'red'),
		('expense', 8, 'その他', 'slate'),
		('income', 0, '給与', 'green'),
		('income', 1, 'その他', 'slate')
)
INSERT INTO `categories` (`id`, `group_id`, `kind`, `name`, `color`, `sort_order`)
SELECT
	-- crypto.randomUUID()と同じ、バージョン4のUUID。
	lower(
		hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' ||
		substr('89ab', 1 + (random() & 3), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))
	),
	`groups`.`id`, defaults.kind, defaults.name, defaults.color, defaults.sort_order
FROM `groups` CROSS JOIN defaults
WHERE NOT EXISTS (
	SELECT 1 FROM `categories` WHERE `categories`.`group_id` = `groups`.`id` AND `categories`.`kind` = defaults.kind
);
