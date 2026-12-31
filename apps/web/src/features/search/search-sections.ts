import type { LocalDate } from "@lifelog/contract";
import type { SearchItem } from "./search-item";

export type SearchSection = { title: string; items: SearchItem[] };

type Dated = SearchItem & { startDate: LocalDate };

const isDated = (item: SearchItem): item is Dated => item.startDate !== null;
const compareDate = (a: Dated, b: Dated) =>
  a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0;

/** 「これから」「締切なし」「これまで」と、前の年ごとに分ける。同じ日のものは、渡した順のままにする。 */
export function searchSections(
  items: SearchItem[],
  today: LocalDate,
): SearchSection[] {
  const isPast = ({ endDate }: SearchItem) =>
    endDate !== null && endDate < today;
  const dated = items.filter(isDated);
  const past = dated
    .filter(isPast)
    .sort((a, b) => compareDate(b, a))
    .map((item) => ({ item, year: item.startDate.slice(0, 4) }));
  const thisYear = today.slice(0, 4);
  return [
    {
      title: "これから",
      items: dated.filter((item) => !isPast(item)).sort(compareDate),
    },
    { title: "締切なし", items: items.filter((item) => !isDated(item)) },
    ...[...Map.groupBy(past, ({ year }) => year)].map(([year, group]) => ({
      title: year === thisYear ? "これまで" : `${year}年`,
      items: group.map(({ item }) => item),
    })),
  ].filter(({ items }) => items.length > 0);
}

/** 先頭からcount件までにする。 */
export function takeSections(
  sections: SearchSection[],
  count: number,
): SearchSection[] {
  let rest = count;
  return sections.flatMap(({ title, items }) => {
    const taken = items.slice(0, rest);
    rest -= taken.length;
    return taken.length > 0 ? [{ title, items: taken }] : [];
  });
}
