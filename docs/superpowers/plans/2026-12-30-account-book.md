# 家計簿 Implementation Plan

> **後から変えたこと:** この計画を書いた後に、支出と固定費の「払った人」をなくし、二人それぞれの負担額だけを記録することにした。割り勘で余る1円は、グループを作った人の負担にする。「一人」では負担する人を選ばせず、記録した人の全額負担にする。今の仕様は[仕様書](../specs/2026-12-29-lifelog-mvp-design.md)にある。下の本文は、最初の計画のまま残している。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 二人の支出、収入、固定費を記録し、合算と、それぞれが実際に負担した額の両方を、カレンダーと家計簿の画面で見られる。

**Architecture:** APIは、期間に入る支出、収入、固定費を「明細」という1つの形にそろえて返す。固定費は毎月の記録を作らず、サーバーがdomainの関数で期間の分を計算して混ぜる。カレンダー、1日の詳細、合計、カテゴリ別の集計は、どれも同じ明細から同じdomainの関数で計算するので、数字が食い違わない。

**Tech Stack:** 5段階目と同じ。新しいライブラリは足さない。

**Spec:** `docs/superpowers/specs/2026-12-29-lifelog-mvp-design.md`、`…-lifelog-database-design.md`、親issue #7

## Global Constraints

- 5段階目と予定のカテゴリの計画のGlobal Constraintsを引き継ぐ。見た目は[画面遷移](https://claude.ai/artifact/KghW8W67fuQiRBUYB9xKsX)の2-3、2-4、3-3から3-6、6-1から6-4、7-1、7-4に合わせる。
- コードとURLでは`account-book`と書く。`ledger`は使わない。
- 金額は円の整数。支出、収入、固定費は1以上99,999,999以下。負担額は0以上。
- 日付の範囲は予定と同じ2000-01-01から2099-12-31まで。メモは2,000文字まで、固定費の名前は前後の空白を除いて1〜100文字。空のメモは`null`。
- 負担の分け方は「一人」「割り勘」「カスタム」。初期値は「一人」で、負担する人は払った人。
- 負担額の合計は、いつも支出額と同じ。割り勘で余る1円は、払った人の負担に足す。負担額はサーバーが決めて保存する。
- 「全体」の支出は支払った全額の合計、メンバーの支出は本人の負担額の合計。収入は受け取った人のもの。収支は収入から支出を引いた額。
- 支出の色は`#b45309`、収入の色は`#047857`を基にし、背景とのコントラスト比を4.5以上にする。色だけに頼らず、収入には「+」を付ける。
- 一覧の行の印は、予定と同じくカテゴリの色にする。担当者の色は使わない。
- 精算額、予算、担当者ごとの分析は作らない。

## Review Focus

- 相手が参加する前の支出と固定費を、参加した後に見る、直す: 負担額が勝手に変わらない。（Task 2、6）
- 固定費を途中の月から変え、その前の月の変更をさらに直す: 過去の月が変わらず、先の月の内容が決まりどおりになる。（Task 6）
- 毎月31日の固定費を、2月、4月、うるう年、年をまたぐ表で見る: 1か月に必ず1回だけ出て、日ごとの合計と月の合計が合う。（Task 6）
- 1日に支出が1億円近くある、収入もある、幅が320px: 金額が隣のマスに重ならず、マスの大きさが変わらない。（Task 4）
- 金額の欄に、全角の数字、カンマ、0、空、小数、桁の多すぎる数を入れる: 読み取れるものは直し、だめなものは理由を出す。（Task 3）

## 共通の決まり

| メソッドとパス（`/api/groups/:groupId`の下） | 役割 |
| --- | --- |
| `GET /account-book?from=&to=` | 期間の明細。固定費も含む。両端を含み、100日まで |
| `GET /transactions/:transactionId` | 1件 |
| `POST /transactions` | 作成 |
| `PUT /transactions/:transactionId` | 更新。読み込んだときの`version`を送る |
| `DELETE /transactions/:transactionId` | 削除。負担額も消える |
| `GET /fixed-costs` | すべての固定費と変更の履歴 |
| `POST /fixed-costs` | 作成 |
| `PUT /fixed-costs/:fixedCostId` | ある月からの内容を変える。`version`を送る |
| `PUT /fixed-costs/:fixedCostId/end` | 最後の月を決めるか、取り消す。`version`を送る |
| `DELETE /fixed-costs/:fixedCostId` | 履歴ごと削除 |

明細は次の形にする。

```ts
type AccountBookEntry = {
  source:
    | { type: "transaction"; id: string }
    | { type: "fixedCost"; id: string; name: string };
  kind: "expense" | "income";
  date: LocalDate;
  amount: number;
  /** 払った人か、受け取った人。 */
  memberId: string;
  category: { id: string; name: string; color: CategoryColor };
  splitMethod: "single" | "half" | "custom" | null; // 収入はnull
  shares: { memberId: string; amount: number }[]; // 収入は空
  note: string | null;
};
```

---

### Task 1: 支出と収入のカテゴリ

**Files:**
- Create: `packages/domain/src/categories/default-categories.ts`、`apps/api/migrations/`
- Modify: `apps/api/src/modules/groups/`（グループの作成）、`apps/web/src/features/categories/`、`apps/web/src/features/groups/settings-screen.tsx`、`apps/web/src/app/category-routes.tsx`、`tests/e2e/categories.spec.ts`

**Interfaces:**
- Produces: `DEFAULT_CATEGORIES: { kind: "expense" | "income"; name: string; color: CategoryColor }[]`、`/settings/categories?kind=expense|income`（省略すると予定）

決めておくこと:
- 最初から用意するもの。並びもこの順。支出: 食費`green`、日用品`teal`、住居`blue`、水道光熱`amber`、通信`sky`、交通`orange`、娯楽`violet`、医療`red`、その他`slate`。収入: 給与`green`、その他`slate`。
- グループの作成と同じ`batch`で入れる。すでにあるグループには、マイグレーションで入れる。その種類のカテゴリが1つでもあるグループには入れない。
- 設定の一覧の上に「予定」「支出」「収入」の切り替えを置く。切り替えても履歴を積まない。追加と編集から戻ると、同じ種類の一覧になる。
- 色の説明は、予定は「選んだ色は、カレンダーの予定に使います。」、支出と収入は「選んだ色は、カテゴリ別の集計と一覧に使います。」。空の画面と一覧の下の説明も種類に合わせる。
- 設定の行は「カテゴリ」のまま、値に「予定、支出、収入」を出し、見出しは「予定と家計簿」にする。

- [ ] **Step 1: APIのテストを書いて実装する。** グループを作ると決めた順と色で入る。作成に失敗すると何も残らない。マイグレーションは、前からあるグループにだけ1回分入り、すでに支出のカテゴリがあるグループでは増えない。
- [ ] **Step 2: 画面のテストを書いて実装する。** 切り替え、戻る先、説明の文、種類ごとに分かれた追加と並び替え。
- [ ] **Step 3: E2E、すべての確認コマンド、画像とGIF、コミット。** `git commit -m "feat: 支出と収入のカテゴリを追加"`

### Task 2: 支出と収入のテーブルとAPI

**Files:**
- Create: `packages/domain/src/account-book/{transaction-rules,split,totals}.ts`、`packages/contract/src/account-book.ts`、`apps/api/src/modules/account-book/{application,infrastructure,presentation}/`、`apps/api/migrations/`（生成）
- Modify: `apps/api/src/shared/infrastructure/schema.ts`、`apps/api/src/{app,index}.ts`

**Interfaces:**
- Produces（domain）:
  - `type Split = { method: "single"; memberId: string } | { method: "half" } | { method: "custom"; shares: Share[] }`、`type Share = { memberId: string; amount: number }`
  - `splitAmount(input: { amount: number; payerId: string; memberIds: string[]; split: Split }): Share[] | undefined`（決まりに合わなければ`undefined`）
  - `type TransactionDraft = { kind: "expense"; amount; date; categoryId; memberId; split: Split; note } | { kind: "income"; amount; date; categoryId; memberId; note }`、`checkTransaction(draft)`（返す形は`checkEvent`と同じ）
  - `amountFor(entry, memberId?: string): number`、`totalsOf(entries, memberId?: string): { expense: number; income: number; balance: number }`
- Produces（contract）: `accountBookEntrySchema`、`transactionSchema`（下書きの項目に`id`、`version`、`category`、`shares`を足したもの）、各リクエストのschema、項目ごとの理由の文

決めておくこと:
- テーブルは下書きのSQLのとおり。負担額は、支出と一緒に`batch`で書く。更新は、`version`が合ったときだけ負担額も入れ替わるようにする。
- `shares`には、0円も含めて、保存したときのメンバー全員の分を入れる。
- 相手がいないグループでは「一人」だけを受け付け、全額を本人の負担にする。
- カテゴリの決まりは予定と同じ。種類の違うもの、ほかのグループのもの、新しく付ける非表示のものは`categoryId`の`validation_failed`にする。
- 種類（支出か収入か）は後から変えられない。
- 並び順は、日付の順、同じ日は支出、収入の順、その中は作った順。作った順がわかる列がなければ足し、DB設計にも書く。

- [ ] **Step 1: domainのテストを書いて実装する**

```ts
test("5,000円の割り勘は、2,500円ずつになる", …)
test("5,001円の割り勘は、払った人が2,501円、相手が2,500円になる", …)
test("一人は、払った人と違う人の全額負担にもできる", …)
test("カスタムの合計が支出額と違う、知らない人がいる、同じ人が2回いるものを断る", …)
test("メンバーが1人なら、一人だけを受け付ける", …)
test("0円、1億円、小数、存在しない日付を断る", …)
test("全体は支払った全額、メンバーは負担額の合計で、収支は収入から支出を引く", …)
```

- [ ] **Step 2: APIのテストを書いて実装する**

```ts
test("支出と収入を作成して、期間の明細と1件の両方で読める", …)
test("負担額の保存に失敗すると、支出も残らない", …)
test("同じversionで同時に更新すると、1つだけ成功し、負担額もその内容になる", …)
test("支出を消すと、負担額も消える", …)
test("相手が参加した後も、参加する前の支出の負担額は変わらない", …)
test("支出に、収入や予定のカテゴリを付けられない", …)
test("非表示のカテゴリは、もともと付いている記録でだけ保存できる", …)
test("ほかのグループの記録は、読めず、変えられず、消せない", …)
test("DBの制約が、別グループのメンバーとカテゴリ、負の負担額を断る", …)
```

- [ ] **Step 3: すべての確認コマンドを通し、コミットする。** `git commit -m "feat: 支出と収入のテーブルとAPIを追加"`

### Task 3: 支出と収入の追加、編集、削除

**Files:**
- Create: `apps/web/src/features/account-book/{transaction-form,add-transaction-screen,edit-transaction-screen,split-field,amount-field}.tsx`、`…/{transaction-form-values,transaction-queries,use-transaction-mutations}.ts`、`apps/web/src/lib/yen.ts`、`apps/web/src/app/transaction-routes.tsx`、`tests/e2e/account-book.spec.ts`
- Modify: `apps/web/src/app/{add-kind-switch,use-category-picker,router}.tsx`、`apps/web/src/features/categories/category-picker.tsx`

**Interfaces:**
- Produces: `/transactions/new?kind=expense|income&day=`、`/transactions/$transactionId/edit`、`parseYen(text: string): number | undefined`、`formatYen(amount: number): string`

決めておくこと:
- 追加画面の切り替えを「予定」「Todo」「支出」「収入」の4つにする。支出と収入の間では、金額、日付、メモ、人を引き継ぐ。予定とTodoのタイトルは今までどおり。
- 金額は、数字のキーボードを出し、入力中もカンマで区切る。全角の数字、空白、カンマ、円の記号は取り除いて読む。カーソルの位置が飛ばないようにする。
- 日付の初期値は、開いていた日、なければ今日。払った人、受け取った人の初期値は自分。
- カテゴリは必須。予定で使う選ぶ画面を、種類を渡して使う。「なし」は出さない。その場で追加もできる。
- 分け方の下に、それぞれの負担額をいつも出す。「一人」では「負担する人」を選べる。払った人を変えたとき、負担する人を自分で選んでいなければ一緒に変わる。
- カスタムは両方の欄に入力でき、片方を入れると残りがもう片方に入る。支出額を変えたら、最後に入力した方を残し、もう片方を計算し直す。残りが負になるなら、理由を出して保存しない。
- 相手がいなければ、分け方を出さない。相手が参加する前の支出を開いたときは、保存した負担額のまま「一人」になる。
- 上書きの防止、相手が消したとき、2回押し、保存の後に戻る先は、予定と同じにする。

- [ ] **Step 1: 画面のテストを書いて実装する。** 初期値、金額の読み取り、3つの分け方、分け方と払った人と金額を行き来したときの負担額、項目ごとの理由、1人のグループ、切り替えでの引き継ぎ。
- [ ] **Step 2: E2Eを書く。** 3つの分け方と収入を保存し、編集画面で同じ内容になる。削除できる。幅320pxではみ出さない。
- [ ] **Step 3: すべての確認コマンド、画像とGIF、コミット。** `git commit -m "feat: 支出と収入を追加、編集、削除できるようにする"`

### Task 4: カレンダーと1日の詳細の金額

**Files:**
- Create: `apps/web/src/features/account-book/{day-entries.tsx,day-totals.ts,use-account-book.ts}`
- Modify: `apps/web/src/features/calendar/{month-cell,month-summary,calendar-screen,day-sheet}.tsx`、`apps/web/src/app/{calendar-page,day-details}.tsx`、`tests/e2e/calendar.spec.ts`

**Interfaces:**
- Consumes: Task 2の`amountFor`と`totalsOf`
- Produces: `dayTotals(entries, memberId?): Map<LocalDate, { expense: number; income: number }>`、`<DayEntries>`

決めておくこと:
- 「家計簿」では、日ごとの支出と、その下に「+」を付けた収入を出す。0円の日は何も出さない。マスの大きさと位置は「予定」と同じ。
- 幅に入らない金額は字を小さくし、それでも入らなければ「1,234万」のように万円未満を切り捨てる。読み上げと1日の詳細では、いつも正確な金額にする。
- 前後の月の日付にも薄く出すが、月の合計には入れない。
- 集計欄は支出、収入、収支。収支は正なら「+」、負なら「-」を付ける。幅320pxで3つとも99,999,999円を超えても、切れないように字を小さくする。
- 1日の詳細には、「予定」「家計簿」のどちらから開いても、予定、Todo、支出、収入をまとめて出す。日付の右に、その日の支出と収入の合計を出す。
- 行の1行目はメモの最初の行、なければカテゴリ名。固定費は名前。2行目に、カテゴリ、「user1が支払い」、分け方を並べる。「一人」で払った人と負担する人が違えば「一人（user2）」と書く。
- メンバーを選ぶと、行の金額も負担額になり、負担が0円の支出は出さない。
- 「家計簿」を表示中の「＋」と「この日に追加」は、支出の追加を開く。
- 読み込みの失敗と再試行は、予定、Todoと同じ扱いにする。家計簿の記録は「家計簿」の表示と1日の詳細で読む。

- [ ] **Step 1: `dayTotals`と画面のテストを書いて実装する。** 全体とメンバーの金額、0円、前後の月、日ごとの合計と月の合計の一致、保存の直後に反映される。
- [ ] **Step 2: E2Eを書く。** 大きな金額、両方がある日、幅320、375、768、1280pxで、座標とマスの大きさが変わらない。
- [ ] **Step 3: すべての確認コマンド、画像とGIF、コミット。** `git commit -m "feat: カレンダーと1日の詳細に支出と収入を表示"`

### Task 5: 家計簿の画面

**Files:**
- Create: `apps/web/src/features/account-book/{account-book-screen,category-breakdown,entry-list}.tsx`、`…/breakdown.ts`、`apps/web/src/app/account-book-page.tsx`
- Modify: `apps/web/src/app/{router,app-shell}.tsx`、`README.md`、`tests/e2e/account-book.spec.ts`

**Interfaces:**
- Produces: `/account-book?month=&member=&tab=entries&category=`、`categoryBreakdown(entries, memberId?): { category; amount: number }[]`

決めておくこと:
- メニューの「Todo」の後（スマホでは「＋」の右）に「家計簿」を足す。
- 月の移動、メンバー、集計欄は、カレンダーと同じ部品を使う。
- 「カテゴリ別」は支出を金額の多い順に並べ、最も多いものを端までとした棒を付ける。0円のカテゴリは出さない。収入は、下に見出しを分けて出す。
- カテゴリを押すと「明細」に移り、そのカテゴリだけになる。上に「外食 ×」とその合計を出し、押すと絞り込みを外す。ブラウザの「戻る」でカテゴリ別に戻る。
- 「明細」は新しい日から並べ、日付ごとに見出しを付ける。行はTask 4と同じ部品。押すと編集に進み、戻ると同じ位置に戻る。
- 記録がない月は、そのことと追加のボタンを出す。
- 「固定費」の切り替えはTask 7で足す。

- [ ] **Step 1: `categoryBreakdown`と画面のテストを書いて実装する。** 並び、合計が集計欄と一致する、絞り込みと解除、非表示のカテゴリの記録も出る、メンバー別。
- [ ] **Step 2: E2E、README、すべての確認コマンド、画像とGIF、コミット。** `git commit -m "feat: 家計簿の画面を追加"`

### Task 6: 固定費のテーブルとAPI

**Files:**
- Create: `packages/domain/src/account-book/fixed-costs.ts`、`packages/contract/src/fixed-costs.ts`、`apps/api/migrations/`（生成）
- Modify: `apps/api/src/modules/account-book/`、`apps/api/src/shared/infrastructure/schema.ts`

**Interfaces:**
- Produces（domain）: `type FixedCost = { id; name; endMonth: YearMonth | null; version; revisions: FixedCostRevision[] }`、`type FixedCostRevision = { effectiveMonth: YearMonth; amount; category; memberId; splitMethod; shares; dayOfMonth }`、`fixedCostEntries(costs: FixedCost[], range: { from: LocalDate; to: LocalDate }): AccountBookEntry[]`、`revisionAt(cost, month): FixedCostRevision | undefined`

決めておくこと:
- テーブルは下書きのSQLのとおり。始まる月は、最初の変更の`effectiveMonth`。
- その月の内容は、その月以前で最も新しい変更。日付がない月は月末にする。
- 変更は、選んだ月から先のすべてに反映する。その月より後にあった変更は消す。始まる月より前は選べない。
- 名前は履歴を持たず、変えるとすべての月に反映する。
- 終わる月は始まる月以降。終わる月より後には出さない。終了した後の変更は、終わる月以前から始まるものだけ受け付ける。
- 負担額、カテゴリ、1人のグループの決まりは支出と同じ。変更のたびにその時点の負担額を保存するので、相手が後から参加しても過去の月は変わらない。
- 非表示のカテゴリは、変更の前の内容に付いていたときだけ保存できる。
- `GET /account-book`に固定費も混ぜる。

- [ ] **Step 1: domainのテストを書いて実装する。** 31日の2月、4月、うるう年、年をまたぐ42日の表、期間の途中で始まる、終わる、変わる、同じ月に2回出ない。
- [ ] **Step 2: APIのテストを書いて実装する。** 家賃を4月から98,000円から100,000円に変えても3月までは同じ、後の変更が消える、終了と取り消し、履歴ごとの削除、同時の更新は1つだけ成功、途中で失敗すると何も変わらない、ほかのグループ。
- [ ] **Step 3: すべての確認コマンドを通し、コミットする。** `git commit -m "feat: 固定費のテーブルとAPIを追加"`

### Task 7: 固定費の画面

**Files:**
- Create: `apps/web/src/features/account-book/{fixed-cost-list,fixed-cost-form,add-fixed-cost-screen,edit-fixed-cost-screen}.tsx`、`…/{fixed-cost-queries,use-fixed-cost-mutations}.ts`、`apps/web/src/app/fixed-cost-routes.tsx`
- Modify: `apps/web/src/features/account-book/account-book-screen.tsx`、`README.md`、`tests/e2e/account-book.spec.ts`

**Interfaces:**
- Consumes: Task 3の金額、分け方の部品とTask 6のAPI
- Produces: `/fixed-costs/new`、`/fixed-costs/$fixedCostId/edit`

決めておくこと:
- 「固定費」には、表示中の月に入るものと合計を出す。まだ始まっていないものと終了したものは、下に分けて出し、「2027年4月から」「2027年3月まで」と書く。
- 追加では「いつから」、編集では「いつから変えるか」を月で選ぶ。初期値は今月。編集で始まる月が今月より後なら、始まる月にする。下に「3月までの金額は¥98,000のまま変わりません」のように、変わらない範囲を書く。
- 選んだ月より後に別の変更があれば、それも置き換わることを書く。
- 編集のフォームは、選んだ月の内容から始める。入力した後に月を変えても、入力は残す。
- 「この固定費を終了」で最後の月を選ぶ。終了したものは取り消せる。「削除」は別に置き、過去の月からも消えることを確認で書く。
- カレンダーと明細の固定費の行を押すと、固定費の編集に進む。

- [ ] **Step 1: 画面のテストを書いて実装する。** 追加、途中の月からの変更、後の変更がある場合の説明、終了と取り消し、削除、月ごとの一覧。
- [ ] **Step 2: E2Eを書く。** 家賃を登録するとカレンダー、合計、カテゴリ別に入る。金額を変えても前の月は変わらない。毎月31日が2月は月末に出る。
- [ ] **Step 3: README、すべての確認コマンド、画像とGIF、コミット。** `git commit -m "feat: 固定費の画面を追加"`
