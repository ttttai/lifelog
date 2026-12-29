import type { HealthResponse } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";

type Props = {
  load: () => Promise<HealthResponse>;
};

export function HealthStatus({ load }: Props) {
  const { data, isPending, isError } = useQuery({
    queryKey: ["health"],
    queryFn: load,
    // つながらないことをすぐ伝える。
    retry: false,
    // 既定ではオフラインの間リクエストが保留され、確認中のままになる。
    networkMode: "always",
  });

  if (isPending) {
    return <p>接続を確認しています…</p>;
  }
  if (isError || data.status !== "ok") {
    return (
      <p role="alert" className="text-red-700">
        サーバーにつながりません
      </p>
    );
  }
  return <p>APIとデータベースにつながりました</p>;
}
