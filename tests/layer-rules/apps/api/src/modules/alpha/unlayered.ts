// @expect layer-rules/module-layer-folder
export const prepare = (db: D1Database) => db.prepare("SELECT 1");
