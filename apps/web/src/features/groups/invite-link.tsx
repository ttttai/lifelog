import { useState } from "react";
import { Button } from "../../components/ui/button";

export const invitationUrl = (token: string) =>
  `${window.location.origin}/invite/${token}`;

export function InviteLink({ url }: { url: string }) {
  const [notice, setNotice] = useState("");

  const share = async () => {
    setNotice("");
    if (navigator.share) {
      try {
        return await navigator.share({ url });
      } catch (error) {
        // 利用者がやめただけなら、何もしない。
        if ((error as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNotice("コピーしました");
    } catch {
      setNotice("コピーできませんでした。リンクを選んでコピーしてください");
    }
  };

  return (
    <div>
      {/* 省略して見せるが、1回の操作で全体を選べる。 */}
      <p className="truncate rounded-[10px] bg-surface px-3.5 py-[17px] text-sm font-medium select-all">
        {url}
      </p>
      <Button className="mt-4" onClick={share}>
        リンクを共有する
      </Button>
      {/* 後から足した枠は読み上げられないことがあるので、置いたままにする。 */}
      <p
        role="status"
        className={notice ? "mt-2 text-center text-xs text-sub" : undefined}
      >
        {notice}
      </p>
    </div>
  );
}
