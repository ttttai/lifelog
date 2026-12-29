// @expect layer-rules/layer-folder
export const prepare = (db: D1Database) => db.prepare("SELECT 1");
