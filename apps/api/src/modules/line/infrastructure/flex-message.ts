import {
  type CategoryColor,
  type DailyReport,
  dayOfWeek,
  type LocalDate,
  type ReportEvent,
  type ReportList,
  type ReportTodo,
  type WeeklyReport,
} from "@lifelog/domain";

// 形はhttps://developers.line.biz/ja/reference/messaging-api/#flex-message。
type FlexText = {
  type: "text";
  text: string;
  size?: string;
  weight?: "bold";
  color?: string;
  wrap?: boolean;
  maxLines?: number;
  flex?: number;
  align?: "end";
  margin?: string;
};
type FlexBox = {
  type: "box";
  layout: "vertical" | "horizontal" | "baseline";
  contents: FlexNode[];
  spacing?: string;
  margin?: string;
  flex?: number;
  width?: string;
  height?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: string;
  cornerRadius?: string;
  paddingAll?: string;
  paddingTop?: string;
};
type FlexNode =
  | FlexText
  | FlexBox
  | { type: "separator"; margin?: string; color?: string }
  | {
      type: "button";
      style: "secondary";
      height: "sm";
      action: { type: "uri"; label: string; uri: string };
    };

export type FlexMessage = {
  type: "flex";
  altText: string;
  contents: { type: "bubble"; body: FlexBox; footer: FlexBox };
};

const INK = "#1f2937";
const SUB = "#6b7280";
const LINE = "#e5e7eb";
const DECREASED = "#15803d";
const INCREASED = "#c2410c";
// カテゴリのない予定。画面の--color-category-noneと同じ。
const NO_CATEGORY = "#a3a3a3";

// 画面（apps/web/src/index.css）の--color-category-*と同じ色。
const CATEGORY_HEX: Record<CategoryColor, string> = {
  red: "#dc2626",
  orange: "#ea580c",
  amber: "#d97706",
  lime: "#65a30d",
  green: "#16a34a",
  teal: "#0d9488",
  sky: "#0284c7",
  blue: "#2563eb",
  violet: "#7c3aed",
  fuchsia: "#c026d3",
  pink: "#db2777",
  slate: "#64748b",
  peach: "#ff8ac4",
  yellow: "#facc15",
  spring: "#a3e635",
  mint: "#34dbb0",
  aqua: "#38c8f5",
  lavender: "#b197fc",
  wine: "#881337",
  brown: "#854d2b",
  olive: "#6b6a12",
  forest: "#14532d",
  navy: "#1e3a8a",
  charcoal: "#333333",
};

const yen = (amount: number) => `￥${amount.toLocaleString("ja-JP")}`;

const dayLabel = (date: LocalDate) =>
  `${Number(date.slice(8))}日(${"日月火水木金土"[dayOfWeek(date)]})`;

const monthDayLabel = (date: LocalDate) =>
  `${Number(date.slice(5, 7))}月${dayLabel(date)}`;

const differenceLabel = (difference: number) =>
  difference === 0
    ? `± ${yen(0)}`
    : `${difference < 0 ? "↓" : "↑"} ${yen(Math.abs(difference))}`;

const text = (value: string, style: Omit<FlexText, "type" | "text"> = {}) =>
  ({ type: "text", text: value, color: INK, ...style }) as const;

const heading = (value: string) =>
  text(value, { size: "sm", weight: "bold", color: SUB });

const separator = { type: "separator", margin: "xl", color: LINE } as const;

/** 印の右に、題名と、日付や名前を置く。 */
const item = (mark: FlexBox, title: string, details: string[]): FlexBox => ({
  type: "box",
  layout: "horizontal",
  spacing: "md",
  margin: "md",
  contents: [
    mark,
    {
      type: "box",
      layout: "vertical",
      flex: 1,
      contents: [
        text(title, { size: "md", wrap: true, maxLines: 2 }),
        ...(details.length > 0
          ? [text(details.join("・"), { size: "sm", color: SUB, wrap: true })]
          : []),
      ],
    },
  ],
});

const colorLine = (color: CategoryColor | null): FlexBox => ({
  type: "box",
  layout: "vertical",
  contents: [],
  width: "4px",
  cornerRadius: "2px",
  backgroundColor: color === null ? NO_CATEGORY : CATEGORY_HEX[color],
});

// 見た目だけの、四角いチェック欄。題名の1行目に高さを合わせる。
const checkbox: FlexBox = {
  type: "box",
  layout: "vertical",
  width: "16px",
  paddingTop: "4px",
  contents: [
    {
      type: "box",
      layout: "vertical",
      contents: [],
      width: "16px",
      height: "16px",
      borderColor: "#9ca3af",
      borderWidth: "2px",
      cornerRadius: "4px",
    },
  ],
};

/** 項目がなければ、見出しも出さない。 */
const section = <Item>(
  title: string,
  { items, omitted }: ReportList<Item>,
  render: (item: Item) => FlexBox,
): FlexBox[] =>
  items.length === 0
    ? []
    : [
        {
          type: "box",
          layout: "vertical",
          contents: [
            heading(title),
            ...items.map(render),
            ...(omitted > 0
              ? [
                  text(`ほか${omitted}件`, {
                    size: "sm",
                    color: SUB,
                    margin: "md",
                  }),
                ]
              : []),
          ],
        },
      ];

const present = (...details: (string | null)[]) =>
  details.filter((detail) => detail !== null);

/** 開始の時刻は、開始の日のすぐ後に置く。月をまたぐときは、両方に月を付ける。 */
const period = ({ startDate, endDate, startTime }: ReportEvent) => {
  const label =
    startDate.slice(0, 7) === endDate.slice(0, 7) ? dayLabel : monthDayLabel;
  const start = present(label(startDate), startTime).join(" ");
  return startDate === endDate ? start : `${start}〜${label(endDate)}`;
};

const weeklyEvent = (event: ReportEvent) =>
  item(
    colorLine(event.color),
    event.title,
    present(period(event), event.memberName),
  );

const weeklyTodo = ({ title, dueDate, memberName }: ReportTodo) =>
  item(checkbox, title, present(`${dayLabel(dueDate)}まで`, memberName));

// 1日の予定は、日付が見出しと同じなので時刻だけにする。
const dailyEvent = (event: ReportEvent) =>
  item(
    colorLine(event.color),
    event.title,
    present(
      event.startDate === event.endDate
        ? (event.startTime ?? "終日")
        : period(event),
      event.memberName,
    ),
  );

const dailyTodo =
  (today: LocalDate) =>
  ({ title, dueDate, memberName }: ReportTodo) =>
    item(
      checkbox,
      title,
      present(
        `${dueDate === today ? "今日" : dayLabel(dueDate)}まで`,
        memberName,
      ),
    );

const bubble = (
  altText: string,
  sections: FlexBox[],
  appUrl: string,
): FlexMessage => ({
  type: "flex",
  altText,
  contents: {
    type: "bubble",
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "20px",
      contents: sections.flatMap((each, index): FlexNode[] =>
        index === 0 ? [each] : [separator, { ...each, margin: "xl" }],
      ),
    },
    footer: {
      type: "box",
      layout: "vertical",
      contents: [
        {
          type: "button",
          style: "secondary",
          height: "sm",
          action: {
            type: "uri",
            label: "開く",
            // Googleは、アプリの中のブラウザでのログインを断ることがある。
            uri: `${appUrl}/?openExternalBrowser=1`,
          },
        },
      ],
    },
  },
});

export function weeklyMessage(
  report: WeeklyReport,
  appUrl: string,
): FlexMessage {
  const { expense, difference, otherAmount } = report;
  const categories = [
    ...report.categories,
    ...(otherAmount > 0 ? [{ name: "ほか", amount: otherAmount }] : []),
  ];
  const spending: FlexBox = {
    type: "box",
    layout: "vertical",
    contents: [
      heading("今週の支出"),
      {
        type: "box",
        layout: "baseline",
        spacing: "md",
        contents: [
          text(yen(expense), { size: "xxl", weight: "bold", flex: 0 }),
          text(differenceLabel(difference), {
            size: "sm",
            weight: "bold",
            color:
              difference === 0 ? SUB : difference < 0 ? DECREASED : INCREASED,
          }),
        ],
      },
      ...categories.map(
        ({ name, amount }): FlexBox => ({
          type: "box",
          layout: "horizontal",
          spacing: "md",
          margin: "md",
          contents: [
            text(name, { size: "sm", flex: 1 }),
            text(yen(amount), { size: "sm", flex: 0, align: "end" }),
          ],
        }),
      ),
    ],
  };
  const shares: FlexBox = {
    type: "box",
    layout: "horizontal",
    spacing: "md",
    contents: report.members.map(
      (member): FlexBox => ({
        type: "box",
        layout: "vertical",
        flex: 1,
        contents: [
          text(member.displayName, { size: "sm", color: SUB }),
          text(yen(member.expense), { size: "lg", weight: "bold" }),
        ],
      }),
    ),
  };
  return bubble(
    `今週の支出 ${yen(expense)}（${differenceLabel(difference)}）`,
    [
      spending,
      shares,
      ...section("来週の予定", report.events, weeklyEvent),
      ...section("来週が締切のTodo", report.todos, weeklyTodo),
    ],
    appUrl,
  );
}

export function dailyMessage(report: DailyReport, appUrl: string): FlexMessage {
  const date = monthDayLabel(report.date);
  const count = (name: string, { items, omitted }: ReportList<unknown>) =>
    items.length === 0 ? null : `${name}${items.length + omitted}件`;
  const counts = present(
    count("予定", report.events),
    count("締切が近いTodo", report.todos),
  );
  return bubble(
    `${date} ${counts.join("・")}`,
    [
      {
        type: "box",
        layout: "vertical",
        contents: [text(date, { size: "xl", weight: "bold" })],
      },
      ...section("今日の予定", report.events, dailyEvent),
      ...section("締切が近いTodo", report.todos, dailyTodo(report.date)),
    ],
    appUrl,
  );
}
