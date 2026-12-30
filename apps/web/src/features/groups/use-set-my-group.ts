import type { Group, MeResponse } from "@lifelog/contract";
import { useQueryClient } from "@tanstack/react-query";
import { ME_QUERY_KEY } from "../../lib/query-client";

// 保存で返ったグループを、自分の情報に反映する。
// beforeWriteは、反映すると表示が変わるので、先に済ませたい処理。
export function useSetMyGroup() {
  const queryClient = useQueryClient();
  return async (group: Group, beforeWrite?: () => Promise<unknown>) => {
    // 実行中の読み直しが、保存する前の内容で上書きしないようにする。
    await queryClient.cancelQueries({ queryKey: ME_QUERY_KEY });
    await beforeWrite?.();
    queryClient.setQueryData<MeResponse>(
      ME_QUERY_KEY,
      (me) => me && { ...me, group },
    );
    // 続けて保存すると応答の順が入れ替わることがあるので、最後に読み直してそろえる。
    void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
  };
}
