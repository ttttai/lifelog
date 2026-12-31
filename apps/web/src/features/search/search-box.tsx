import { SEARCH_TEXT_MAX_LENGTH } from "@lifelog/contract";
import { useRef } from "react";
import { SearchIcon } from "../../components/search-icon";

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** 確定のキーを押したとき。 */
  onSubmit: () => void;
  onClear: () => void;
};

export function SearchBox({ value, onChange, onSubmit, onClear }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <search className="min-w-0 flex-1">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
          // 結果が見えるように、スマホのキーボードを閉じる。
          input.current?.blur();
        }}
        className="relative flex h-10 items-center rounded-xl bg-surface text-sub outline-ink focus-within:outline-2"
      >
        <SearchIcon className="pointer-events-none absolute left-3" />
        {/* 16px未満にすると、iOSは入力のときに画面を拡大する。 */}
        <input
          ref={input}
          type="search"
          aria-label="探す言葉"
          placeholder="予定、Todo、家計簿を探す"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={SEARCH_TEXT_MAX_LENGTH}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-full min-w-0 flex-1 appearance-none rounded-xl bg-transparent pr-11 pl-[38px] text-base text-ink outline-none placeholder:text-sub [&::-webkit-search-cancel-button]:hidden"
        />
        {value !== "" && (
          <button
            type="button"
            aria-label="言葉を消す"
            onClick={() => {
              onClear();
              input.current?.focus();
            }}
            className="absolute -top-0.5 right-0 flex size-11 cursor-pointer items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-link"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 10 10"
              className="size-2.5 overflow-visible fill-none stroke-current stroke-2 [stroke-linecap:round]"
            >
              <path d="M0 0L10 10M10 0L0 10" />
            </svg>
          </button>
        )}
      </form>
    </search>
  );
}
