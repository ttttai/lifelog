# カレンダーの枠 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 月、メンバー、「予定 / 家計簿」を切り替えても位置とマスの大きさが変わらないカレンダーを表示する。

**Architecture:** 日付と祝日の計算は`packages/domain`、画面は`features/calendar`。表示中の月、メンバー、種類はURLの検索パラメータに置き、画面を行き来しても引き継ぐ。マスの中身と集計欄は外から渡す形にし、4段階目以降はそこに入れるだけにする。

**Tech Stack:** 2段階目と同じ。新しいパッケージは追加しない。

**Spec:** `docs/superpowers/specs/2026-12-29-lifelog-mvp-design.md`の「月表示」「切り替えてもカレンダーを動かさない」「月の移動」、親issue #4

## Global Constraints

- 2段階目の計画（`2026-12-29-groups.md`）のGlobal Constraintsを引き継ぐ。
- 見た目は[画面遷移](https://claude.ai/artifact/KghW8W67fuQiRBUYB9xKsX)の2-1、2-3、8-1に合わせる。
- 日曜始まりで、どの月も6週（42日）。日付は`YYYY-MM-DD`、月は`YYYY-MM`の文字列。今日は日本時間（`Asia/Tokyo`）で決め、端末の時間帯には従わない。
- 表示できる月は`2000-01`から`2099-12`。範囲の外と形の違う値は、当月として扱う。
- 月の移動は1か月ずつ。見出しは押せない。
- 切り替えで動いてはいけないもの: カレンダーの左上の座標、マスの幅と高さ、集計欄の高さ。
- 画面の種類の名前は`schedule`（予定）と`account-book`（家計簿）。

## Review Focus

- 日本以外の時間帯の端末、日本時間の0時の前後: 今日の印が日本の日付に付く。（Task 1、2）
- アプリを開いたまま日付が変わる: 画面に戻ったとき、今日の印が新しい日付に移る。（Task 2）
- 20文字の表示名が2つ並ぶ: 切り替えの幅と高さが変わらず、入らない分は省略される。（Task 3）
- URLのメンバーの番号が、自分のグループにない: 「全体」として表示する。（Task 3）
- 縦にスクロールしようとした指の動き、2本の指での拡大: 月が変わらない。（Task 4）

---

### Task 1: 月の計算と祝日

**Files:**
- Create: `packages/domain/src/calendar/{holidays,year-month,today}.ts`
- Modify: `packages/domain/src/index.ts`
- Test: 同じ場所の`*.test.ts`、`packages/domain/src/calendar/holidays.fixture.ts`

**Interfaces:**
- Consumes: `LocalDate`、`YearMonth`、`monthGrid`
- Produces: `holidayName(date: LocalDate): string | undefined`、`addMonths(month: YearMonth, count: number): YearMonth`、`toYearMonth(date: LocalDate): YearMonth`、`parseYearMonth(value: string): YearMonth | undefined`（`2000-01`から`2099-12`だけ）、`dayOfWeek(date: LocalDate): 0 | 1 | 2 | 3 | 4 | 5 | 6`（0が日曜）、`todayInJapan(now: Date): LocalDate`

決めておくこと:
- 祝日は、2022年以降の「国民の祝日に関する法律」の決まりから計算する。データを取り込む方法では、内閣府の一覧が翌年までしかなく、毎年の更新が要るため。2021年以前は一部が実際と違うことを、コメントに書く。
- 春分の日と秋分の日は、広く使われる近似式で求める（2099年まで）。
- 振替休日は「祝日が日曜なら、その後の最初の祝日でない日」、国民の休日は「前日と翌日が祝日の、祝日でない日」。
- 計算の正しさは、内閣府の一覧（`https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv`、2022年から載っている最後の年まで）とすべて突き合わせて確かめる。一覧はテスト用のデータとして写し、取得日と出典を書く。

- [ ] **Step 1: 失敗するテストを書く**

```ts
test("2022年以降の祝日が内閣府の一覧とすべて一致する", …)   // 日付の集合も名前も同じ
test("祝日が日曜なら振替休日になる", …)                      // 2024-02-12、連続する祝日の後の2026-05-06
test("祝日に挟まれた日は国民の休日になる", …)                // 2026-09-22、2032-09-21
test("12月の次は翌年の1月になる", …)                         // addMonths("2026-12", 1) === "2027-01"、-1、±12
test.each(["2026-13", "26-01", "1999-12", "2100-01", ""])("%s は月として扱わない", …)
test("日本時間の0時に日付が変わる", …)                       // 2026-12-31T14:59:59Z → 2026-12-31、15:00:00Z → 2027-01-01
```

- [ ] **Step 2: 実装してテストを通す。** `todayInJapan`は時差9時間を足して求め、端末の設定を使わない。
- [ ] **Step 3: すべての確認コマンドを通し、コミットする。** `git commit -m "feat: 祝日と月の計算を追加"`

### Task 2: 月の表示

**Files:**
- Create: `apps/web/src/features/calendar/{month-calendar,month-cell,month-heading,calendar-screen}.tsx`、`apps/web/src/lib/use-today.ts`、`tests/e2e/calendar.spec.ts`
- Delete: `apps/web/src/features/groups/group-home.tsx`
- Modify: `apps/web/src/app/{router,app-shell}.tsx`

**Interfaces:**
- Consumes: Task 1の関数、`AppShell`（2段階目）
- Produces: `<MonthCalendar month today renderDay={(date: LocalDate) => ReactNode} />`、`useToday(): LocalDate`
- Produces: `/`の検索パラメータ`month`。省略すると当月。共通のルートで受け取り、メニューのリンクは今の検索パラメータを引き継ぐ。

決めておくこと:
- 画面の高さは`100dvh`。見出し、切り替え、集計欄、曜日の行は高さを固定し、残りを6つの行で等分する。中身がはみ出したら隠し、マスは広げない。
- 375×667の画面でも、縦にスクロールせずに6週が見える。
- 日付の色: 祝日と日曜は`#dc2626`、土曜は`#2563eb`（祝日が優先）。今日は濃い丸に白文字。前後の月は薄くする。
- 表は`role="grid"`にせず、見出し付きの`table`で作る。各マスに`<time dateTime>`を置き、祝日の名前は読み上げと`title`で伝える。
- `useToday`は`useSyncExternalStore`で作り、画面に戻ったとき（`visibilitychange`）と、日本時間の0時に更新する。

- [ ] **Step 1: 失敗するテストを書く**

```tsx
test("2026年2月も42日分を表示する", …)
test("祝日と日曜は赤、土曜は青、祝日の土曜は赤になる", …)
test("今日の日付にだけ印が付く", …)
test("画面に戻ったとき、日付が変わっていれば印が移る", …)
test("monthが正しくなければ当月を表示する", …)
```

- [ ] **Step 2: 実装してテストを通す。**
- [ ] **Step 3: E2Eを書く。** 375×667、375×812、1280×800で、ページが縦にも横にもスクロールしないことと、42マスの大きさがそろうことを確かめる。
- [ ] **Step 4: すべての確認コマンドを通し、画像を撮り、コミットする。** `git commit -m "feat: 祝日が入った月のカレンダーを表示"`

### Task 3: メンバーと「予定 / 家計簿」の切り替え

**Files:**
- Create: `apps/web/src/components/ui/segmented-control.tsx`、`apps/web/src/features/calendar/{member-switch,view-switch,month-summary}.tsx`
- Modify: `apps/web/src/features/calendar/calendar-screen.tsx`、`apps/web/src/app/router.tsx`、`tests/e2e/calendar.spec.ts`

**Interfaces:**
- Consumes: `useMe`の`group.members`、`myMemberId`（2段階目）
- Produces: 検索パラメータ`member`（省略すると全体）と`view`（`account-book`だけ書く。省略すると予定）。`<SegmentedControl label options value onChange />`
- Produces: `<MonthSummary view="schedule" events={number} openTodos={number} />`、`<MonthSummary view="account-book" expense={number} income={number} />`（収支は中で計算する）

決めておくこと:
- 並びは「全体、自分、相手」。相手がいなければ「全体、自分」。
- 切り替えは`replace`で行い、戻るボタンで切り替えの履歴をたどらせない。
- この段階では、件数も金額も0を渡す。金額は`￥0`、収支は`＋￥0`ではなく`￥0`、プラスは`＋￥1,000`、マイナスは`−￥1,000`。
- `SegmentedControl`はラジオボタンで作り、矢印キーで選べる。

- [ ] **Step 1: 失敗するテストを書く**

```tsx
test("自分が2人目でも、自分、相手の順に並ぶ", …)
test("相手がいなければ、全体と自分だけになる", …)
test("知らないmemberは全体として扱う", …)
test("切り替えても表示中の月は変わらない", …)
test("収支は支出と収入から計算し、符号を付ける", …)
```

- [ ] **Step 2: 実装してテストを通す。**
- [ ] **Step 3: E2Eを書く。** 「予定」と「家計簿」、3つのメンバー、20文字の表示名、5週と6週の月で、カレンダーの座標と全マスの大きさが完全に同じことを比べる。表示名を変えると切り替えの名前も変わる。
- [ ] **Step 4: すべての確認コマンドを通し、画像とGIFを撮り、コミットする。** `git commit -m "feat: メンバーと予定・家計簿の切り替えを追加"`

### Task 4: 月の移動

**Files:**
- Create: `apps/web/src/features/calendar/{use-month-navigation,swipe}.ts`
- Modify: `apps/web/src/features/calendar/{month-heading,calendar-screen}.tsx`、`tests/e2e/calendar.spec.ts`

**Interfaces:**
- Produces: `swipeDirection(start: Point, end: Point): "previous" | "next" | undefined`、`useMonthNavigation(): { month; goPrevious; goNext; goToday }`

決めておくこと:
- 横に50px以上動き、縦の動きの1.5倍を超えたらスワイプとみなす。左へ動かすと翌月。2本以上の指と、途中で取り消された操作は無視する。カレンダーには`touch-action: pan-y pinch-zoom`を付ける。
- 矢印の`aria-label`は「前の月」「次の月」。押せる範囲は44px四方以上。`2000-01`と`2099-12`では、その先へ進む矢印を押せなくする。
- 「今日」は当月に戻る。検索パラメータの`month`は消す。
- 月の移動も`replace`で行う。

- [ ] **Step 1: 失敗するテストを書く**

```ts
test.each([
  ["左へ60px", { x: 200, y: 300 }, { x: 140, y: 300 }, "next"],
  ["右へ60px", { x: 140, y: 300 }, { x: 200, y: 300 }, "previous"],
  ["左へ49px", { x: 200, y: 300 }, { x: 151, y: 300 }, undefined],
  ["斜め", { x: 200, y: 300 }, { x: 140, y: 350 }, undefined],
])(…)
test("指が2本のときは月が変わらない", …)
test("矢印で1か月ずつ移動し、「今日」で当月に戻る", …)
test("12月の次は翌年の1月になり、メンバーと種類は変わらない", …)
```

- [ ] **Step 2: 実装してテストを通す。**
- [ ] **Step 3: E2Eを書く。** 矢印、タッチのスワイプ、「今日」で移動し、そのたびに座標とマスの大きさが同じことを確かめる。
- [ ] **Step 4: すべての確認コマンドを通し、画像とGIFを撮り、コミットする。** `git commit -m "feat: スワイプと矢印で月を移動できるようにする"`
