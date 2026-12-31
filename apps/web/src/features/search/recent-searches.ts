import { useState } from "react";

const MAX_COUNT = 10;

function load(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((word) => typeof word === "string")
      : [];
  } catch {
    // 正しく読めないものは、ないものとして扱う。
    return [];
  }
}

function save(key: string, words: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(words));
  } catch {
    // 端末に残せなくても、検索と、結果を開くことは続けられるようにする。
  }
}

/**
 * 最近の検索を、新しい順に。この端末だけに残す。同じ端末でほかの人がログインしても
 * 見えないように、メンバーごとに分ける。
 */
export function useRecentSearches(memberId: string) {
  const key = `lifelog:recentSearches:${memberId}`;
  const [words, setWords] = useState(() => load(key));
  return {
    words,
    remember(word: string) {
      const next = [word, ...load(key).filter((each) => each !== word)].slice(
        0,
        MAX_COUNT,
      );
      save(key, next);
      setWords(next);
    },
    clear() {
      save(key, []);
      setWords([]);
    },
  };
}
