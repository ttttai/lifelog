import { z } from "zod";

/**
 * 新しい記録の番号。画面が追加を開いたときに決める。応答が届かずにもう一度
 * 保存しても、APIが同じ記録だとわかる。
 */
export const newRecordFields = {
  id: z.uuid({ error: "追加の画面を開き直してください" }),
};

export type NewRecord<Draft> = Draft & { id: string };
