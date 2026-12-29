# 予定のカテゴリ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 予定に、自分たちで名前と色を決めたカテゴリを付け、その色でカレンダーに表示できる。

**Architecture:** カテゴリは`categories`の1つのテーブルに種類（`kind`）を付けて持ち、家計簿の支出と収入でも同じテーブル、API、画面を使う。この計画で使う種類は`event`だけ。予定のAPIはカテゴリの名前と色も一緒に返し、カレンダーはカテゴリの一覧を読まずに描く。帯の色は1つの関数で決める。

**Tech Stack:** 5段階目と同じ。新しいライブラリは足さない。

**Spec:** `docs/superpowers/specs/2026-12-29-lifelog-mvp-design.md`、`…-lifelog-database-design.md`、親issue #5

## Global Constraints

- 5段階目までの計画のGlobal Constraintsを引き継ぐ。見た目は[画面遷移](https://claude.ai/artifact/KghW8W67fuQiRBUYB9xKsX)の7-1、7-4、7-5に合わせる。予定のフォームの行は3-1にならう。
- 予定のカテゴリは、家計簿の支出、収入とは別の一覧にする。
- 予定のカテゴリは任意。選ばなくても保存できる。
- 帯の色はカテゴリだけで決める。カテゴリがなければ灰色。担当者の色や印は付けない。誰の予定かは「全体」「user1」「user2」の絞り込みと、1日の詳細の文字でわかるようにする。
- Todoのチェック欄も担当者の色をやめ、灰色にそろえる。
- 名前は前後の空白を除いて1〜20文字。コードポイントで数える。
- 色は次の12色から選ぶ。DBとAPIでは名前で持つ。
  `red #dc2626`、`orange #ea580c`、`amber #d97706`、`lime #65a30d`、`green #16a34a`、`teal #0d9488`、`sky #0284c7`、`blue #2563eb`、`violet #7c3aed`、`fuchsia #c026d3`、`pink #db2777`、`slate #64748b`
- カテゴリは消せない。非表示にすると新しく選べなくなり、付けてある予定には残る。

## Review Focus

- 編集している予定のカテゴリを、相手が非表示にする: 付いているカテゴリはそのまま保存でき、選択欄にも残る。（Task 3）
- 名前や色を変えた直後にカレンダーに戻る: 古い色が残らない。（Task 2、3）
- 並び替えている間に、相手がカテゴリを足す: 並びを勝手に上書きせず、読み直して知らせる。（Task 1、2）
- 予定とTodoがすでにある手元のDBに、マイグレーションをかける: 予定も紐づけも消えない。（Task 3）
- 予定の入力の途中でカテゴリを足す: 入力したものが消えない。（Task 3）

## 共通の決まり

| メソッドとパス（`/api/groups/:groupId`の下） | 役割 |
| --- | --- |
| `GET /categories?kind=event` | 並び順のすべて。非表示も含む |
| `POST /categories` | 作成。`{ kind, name, color }`。一番後ろに入る |
| `PUT /categories/:categoryId` | 名前と色の変更。`{ name, color }` |
| `PUT /categories/:categoryId/visibility` | `{ hidden: boolean }` |
| `PUT /categories/order` | `{ kind, categoryIds }`。その種類のすべてを、新しい順で送る |

名前と色は、後から保存した方を残す。`version`は持たない。並び替えは、送られた一覧が今あるものと一致しなければ409で断る。

---

### Task 1: カテゴリのテーブルとAPI

**Files:**
- Create: `packages/domain/src/categories/category-rules.ts`、`packages/contract/src/categories.ts`、`apps/api/src/modules/categories/{application,infrastructure,presentation}/`、`apps/api/migrations/`（生成）
- Modify: `apps/api/src/shared/infrastructure/schema.ts`、`apps/api/src/{app,index}.ts`、設計書2つと下書きのSQL

**Interfaces:**
- Produces（domain）: `CATEGORY_KINDS = ["event", "expense", "income"]`、`CATEGORY_COLORS`（上の12個）、`CATEGORY_NAME_MAX_LENGTH = 20`、`checkCategory(draft: { name: string; color: CategoryColor })`（返す形は`checkEvent`と同じ）
- Produces（contract）: `categorySchema` = `{ id, kind, name, color, hidden: boolean }`、`categoriesResponseSchema` = `{ categories: Category[] }`、各リクエストのschema、`categoryProblemMessage`
- Produces（api）: `CategoryRepository`。どの関数も第1引数は`GroupAccess`。

決めておくこと:
- 列は下書きのSQLのとおりで、`kind`に`event`を足す。`UNIQUE(group_id, id, kind)`は、予定や支出が種類も一緒に参照するために使う。
- 最初から用意する予定のカテゴリはない。支出と収入の分は6段階目で足す。
- 1つの種類につき100件まで。超えたら理由を返す。
- 並び替えの確認と書き込みは、D1の`batch`で1回にまとめる。

- [ ] **Step 1: domainのテストを書いて実装する。** 空白だけの名前、21文字の名前、一覧にない色を断る。前後の空白を除く。
- [ ] **Step 2: APIのテストを書いて実装する**

```ts
test("作成すると一番後ろに入り、種類ごとに分かれて返る", …)
test("名前と色を変えられる", …)
test("非表示にして戻すと、元の並びに出る", …)
test("並び替えると、その順で返る", …)
test("足りない、余分、重なりのある並びは409で断り、並びを変えない", …)
test("同時に作っても、並び順が重ならない", …)
test("101件目は断る", …)
test("ほかのグループのカテゴリは、読めず、変えられず、並びにも入れられない", …)
```

- [ ] **Step 3: 設計書を直す。** 予定のカテゴリ、帯の色、設定の画面、`events.category_id`を書く。FigmaのER図には予定のカテゴリがまだないことも書く。
- [ ] **Step 4: すべての確認コマンドを通し、コミットする。** `git commit -m "feat: カテゴリのテーブルとAPIを追加"`

### Task 2: カテゴリの設定画面

**Files:**
- Create: `apps/web/src/features/categories/{category-list-screen,category-form,add-category-screen,edit-category-screen}.tsx`、`…/{category-queries,use-category-mutations}.ts`、`apps/web/src/lib/category-colors.ts`、`apps/web/src/app/category-routes.tsx`、`tests/e2e/categories.spec.ts`
- Modify: `apps/web/src/index.css`、`apps/web/src/features/groups/settings-screen.tsx`、`apps/web/src/app/router.tsx`

**Interfaces:**
- Consumes: Task 1のAPI
- Produces: `/settings/categories`、`/settings/categories/new`、`/settings/categories/$categoryId`、`<CategoryForm>`（Task 3でも使う）、`categoriesQuery(groupId, kind)`、`categoryColors: Record<CategoryColor, { dot: string; bar: string }>`

決めておくこと:
- 設定に「カテゴリ」の行を足す。今は種類が予定だけなので、一覧の上の切り替えは出さない。6段階目で「予定」「支出」「収入」の切り替えを足せる作りにする。
- 一覧の行は、並び替えの印、色、名前、「非表示にする」。非表示のものは薄くして後ろに分け、「表示する」で戻す。
- 並び替えは、印を持って動かすか、印にフォーカスして上下の矢印キーで行う。動かした結果を読み上げる。失敗したら元に戻して理由を出す。
- 1件もなければ、何に使うかと「追加」を出す。
- 色は12個から1つを選ぶラジオボタンにし、色の名前を読み上げる。最初は、まだ使っていない色のうち一番前を選ぶ。
- 色の説明は「選んだ色は、カレンダーの予定に使います。」にする。
- 帯の文字色と背景の明るさの比は4.5以上にする。

- [ ] **Step 1: 画面のテストを書いて実装する。** 追加、変更、非表示と戻す、矢印キーでの並び替え、失敗と409、2回押し。
- [ ] **Step 2: E2Eを書く。** 追加して色を変え、並び替え、読み込み直しても残る。幅320pxではみ出さない。
- [ ] **Step 3: すべての確認コマンドを通し、画像とGIFを撮り、コミットする。** `git commit -m "feat: カテゴリの設定画面を追加"`

### Task 3: 予定のカテゴリ

**Files:**
- Create: `apps/web/src/features/categories/category-picker.tsx`、`apps/web/src/lib/event-color.ts`、`apps/api/migrations/`（生成）
- Modify: `packages/{domain,contract}/src/events*`、`apps/api/src/modules/events/`、`apps/web/src/features/{events,calendar}/`、`apps/web/src/app/{event-routes,calendar-page}.tsx`、`README.md`、`tests/e2e/{events,calendar}.spec.ts`

**Interfaces:**
- Consumes: Task 1のテーブル、Task 2の`<CategoryForm>`と`categoryColors`
- Produces: `EventDraft`に`categoryId: string | null`、`eventSchema`に`category: { name: string; color: CategoryColor } | null`

決めておくこと:
- `events`に`category_id`と、いつも`event`の`category_kind`を足し、`(group_id, category_id, category_kind)`で`categories`を参照する。SQLiteでは表を作り直すので、予定とTodoの紐づけがあるDBで、どの行も失われないことをテストする。
- ほかのグループやほかの種類、もうないカテゴリを指定したら、`categoryId`の`validation_failed`にする。非表示のカテゴリは、もともと付いている予定でだけ保存できる。
- フォームの「誰の予定」の下に「カテゴリ」の行を置き、値は色と名前、なければ「なし」。押すと下から選ぶ画面が開く。先頭に「なし」、最後に「カテゴリを追加」を置く。追加はその場で名前と色を入れ、保存すると選ばれた状態で予定のフォームに戻る。
- 色は`eventColor(category)`だけで決める。月の表、1日の詳細、予定の画面、紐づける予定の選択で使う。灰色は、12色の`slate`と見分けられる明るさにする。
- 1日の詳細の行には、時刻、担当者、カテゴリを文字で並べる。担当者は「全員」も書く。カテゴリがなければ書かない。
- マスの読み上げは今までどおりで、色だけに頼る情報を増やさない。使わなくなった担当者の色の指定は消す。
- 予定の画面に「カテゴリ」の行を足す。ないときは「なし」。
- カテゴリの名前や色を変えたら、予定も読み直す。
- 「家計簿」の表示は変えない。

- [ ] **Step 1: 移行のテスト、domainとAPIのテストを書いて実装する。**
- [ ] **Step 2: 画面のテストを書いて実装する。** 色の決まり、選択、その場での追加、非表示のカテゴリが付いた予定の編集、失敗。
- [ ] **Step 3: E2Eを書く。** カテゴリを足しながら予定を作り、カレンダーがその色になる。色を変えると予定も変わる。カレンダーの座標とマスの大きさが変わらない。
- [ ] **Step 4: READMEを直し、すべての確認コマンドを通し、画像とGIFを撮り、コミットする。** `git commit -m "feat: 予定にカテゴリを付けられるようにする"`
