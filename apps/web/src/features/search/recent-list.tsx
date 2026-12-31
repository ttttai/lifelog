import { SearchIcon } from "../../components/search-icon";

type Props = {
  words: string[];
  onSelect: (word: string) => void;
  onClear: () => void;
};

/** 最近の検索。押すと、その言葉で探す。 */
export function RecentList({ words, onSelect, onClear }: Props) {
  if (words.length === 0) return null;
  return (
    <section aria-labelledby="recent-searches" className="px-1">
      <div className="flex items-center justify-between">
        <h2 id="recent-searches" className="text-xs/4 font-bold text-sub">
          最近の検索
        </h2>
        <button
          type="button"
          onClick={onClear}
          className="-mr-2 min-h-11 min-w-11 cursor-pointer px-2 text-[13px] font-medium text-link"
        >
          消す
        </button>
      </div>
      <ul>
        {words.map((word) => (
          <li key={word} className="border-b border-line">
            <button
              type="button"
              onClick={() => onSelect(word)}
              className="flex min-h-[46px] w-full cursor-pointer items-center gap-3 py-2 text-left text-[15px] -outline-offset-2 focus-visible:outline-2 focus-visible:outline-link"
            >
              <SearchIcon className="-m-0.25 size-4.5 stroke-faint" />
              <span className="min-w-0 wrap-anywhere">{word}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
