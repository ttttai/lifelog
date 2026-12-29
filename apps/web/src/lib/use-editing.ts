import type { UseQueryResult } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError, isNotFound } from "./api-client";
import { focusHeading } from "./focus-heading";

/** 1件の編集。queryのdataは、削除されていればnull。 */
export function useEditing<T>(query: UseQueryResult<T | null>) {
  // 入力欄の元にした内容。裏で読み直しても、入力と、上書きを防ぐversionは変えない。
  // 削除されていればnull。
  const [opened, setOpened] = useState<T | null>();
  // 前に読んだものではなく、この画面で読み直したものから始める。
  if (
    opened === undefined &&
    query.data !== undefined &&
    query.isFetchedAfterMount &&
    !query.isError
  ) {
    setOpened(() => query.data);
  }
  const [loads, setLoads] = useState(0);
  const [conflicted, setConflicted] = useState(false);
  const [reload, setReload] = useState<"loading" | "failed">();
  // 読み込んでいる間に編集へ戻ったら、後から届いた内容は使わない。
  const reloadCount = useRef(0);

  const showDeleted = () => {
    setOpened(null);
    // 押したボタンは消える。
    focusHeading();
  };

  return {
    opened,
    /** 最新を読み込むと変わる値。入力欄のkeyにすると、入力が置き換わる。 */
    loads,
    /** 入力を残したまま、元にした内容とversionだけを、自分が保存したものに替える。 */
    follow: (saved: T) => setOpened(() => saved),
    showDeleted,
    /** 保存できなかったとき。フォームで伝える理由だけを、onErrorに渡す。 */
    handleSaveError(error: unknown, onError: (error?: unknown) => void) {
      if (isNotFound(error)) {
        showDeleted();
      } else if (
        error instanceof ApiError &&
        error.code === "version_conflict"
      ) {
        setConflicted(true);
        onError();
      } else {
        onError(error);
      }
    },
    /** 先に変更されていたとき、どうするかを選ぶまでの間だけある。 */
    conflict: conflicted
      ? {
          reload,
          backToEditing() {
            reloadCount.current += 1;
            setConflicted(false);
            setReload(undefined);
          },
          async loadLatest() {
            reloadCount.current += 1;
            const count = reloadCount.current;
            setReload("loading");
            const { data, isError } = await query.refetch();
            if (count !== reloadCount.current) return;
            setReload(isError ? "failed" : undefined);
            if (isError || data === undefined) return;
            setOpened(() => data);
            setLoads((current) => current + 1);
            setConflicted(false);
          },
        }
      : undefined,
  };
}

export type Conflict = NonNullable<
  ReturnType<typeof useEditing<unknown>>["conflict"]
>;
