import { expect, test } from "vitest";
import { sampleEvent } from "../../test-api";
import {
  changeEndDate,
  changeEndTime,
  changeStartDate,
  changeStartTime,
  checkValues,
  type EventFormValues,
  editValues,
  newValues,
} from "./event-form-values";

const at = (hour: number) =>
  newValues({
    day: "2027-01-24",
    draft: { title: "", memberId: null },
    hour,
  });
const values = (changed: Partial<EventFormValues> = {}): EventFormValues => ({
  ...at(11),
  title: "ランチ",
  ...changed,
});
const event = (changed: Parameters<typeof sampleEvent>[0]) =>
  editValues(sampleEvent(changed), 11);

test.each([
  [0, false, "01:00", "02:00"],
  [11, false, "12:00", "13:00"],
  // 翌日の0時ではなく、その日のうちに終える。
  [22, false, "23:00", "23:59"],
  [23, true, "23:00", "23:59"],
])("%i時台に開いたときの初期値", (hour, allDay, startTime, endTime) => {
  expect(at(hour)).toMatchObject({
    startDate: "2027-01-24",
    endDate: "2027-01-24",
    allDay,
    startTime,
    endTime,
    recurrence: "none",
  });
});

test("開始日を動かすと、終了日も同じだけ動く", () => {
  const trip = event({ startDate: "2027-01-30", endDate: "2027-02-01" });

  expect(changeStartDate(trip, "2027-02-27").endDate).toBe("2027-03-01");
  expect(changeStartDate(trip, "2027-01-01").endDate).toBe("2027-01-03");
});

test("年を打っている途中の値では終了日を動かさず、打ち終わると動かす", () => {
  const trip = event({ startDate: "2027-01-30", endDate: "2027-02-01" });

  let typed = trip;
  for (const date of ["0002-01-30", "0020-01-30", "0202-01-30", ""]) {
    typed = changeStartDate(typed, date);
    expect(typed.startDate).toBe(date);
    expect(typed.endDate).toBe("2027-02-01");
  }
  expect(changeStartDate(typed, "2028-01-30").endDate).toBe("2028-02-01");
});

test("終了日が2099年を過ぎるときや、もう前後が逆のときは動かさない", () => {
  const trip = event({ startDate: "2027-01-30", endDate: "2027-02-01" });
  expect(changeStartDate(trip, "2099-12-31").endDate).toBe("2027-02-01");

  const reversed = changeEndDate(trip, "2027-01-20");
  expect(changeStartDate(reversed, "2027-01-18").endDate).toBe("2027-01-20");
});

test("開始日が空の間に決めた終了日は、開始日を入れても動かさない", () => {
  const cleared = changeStartDate(values(), "");
  const ended = changeEndDate(cleared, "2027-01-28");

  expect(changeStartDate(ended, "2027-01-26").endDate).toBe("2027-01-28");
});

test("同じ日の予定は、開始時刻を動かすと終了時刻も同じだけ動く", () => {
  expect(changeStartTime(values(), "13:30").endTime).toBe("14:30");
  expect(changeStartTime(values(), "09:05").endTime).toBe("10:05");
});

test("終了時刻は23:59で止め、開始時刻を戻すと間隔も戻る", () => {
  const late = changeStartTime(values(), "23:30");
  expect(late.endTime).toBe("23:59");
  expect(changeStartTime(late, "22:59").endTime).toBe("23:59");
  expect(changeStartTime(late, "09:00").endTime).toBe("10:00");

  const ended = changeEndTime(late, "23:45");
  expect(changeStartTime(ended, "20:00").endTime).toBe("20:15");
});

test("開始時刻が23:59なら、終了時刻の誤りとして伝える", () => {
  expect(checkValues(changeStartTime(values(), "23:59"))).toEqual({
    errors: { endTime: "終了時刻は開始時刻より後にしてください" },
  });
});

test("日をまたぐ予定では、開始時刻を動かしても終了時刻は変わらない", () => {
  const overnight = changeEndDate(values(), "2027-01-25");

  expect(changeStartTime(overnight, "15:00").endTime).toBe("13:00");
});

test("開始時刻が空の間は、終了時刻を動かさない", () => {
  const cleared = changeStartTime(values(), "");
  expect(cleared.endTime).toBe("13:00");
  expect(changeStartTime(cleared, "14:00").endTime).toBe("15:00");
});

test("終日では時刻を送らず、画面には残す", () => {
  const result = checkValues(values({ allDay: true }));

  expect(result).toMatchObject({
    draft: { title: "ランチ", startTime: null, endTime: null },
  });
  expect(event({}).startTime).toBe("12:00");
});

test("繰り返しの終了日は、繰り返すときだけ送る", () => {
  const until = { recurrenceUntil: "2027-03-31" };

  expect(checkValues(values(until))).toMatchObject({
    draft: { recurrence: "none", recurrenceUntil: null },
  });
  expect(checkValues(values({ recurrence: "weekly", ...until }))).toMatchObject(
    { draft: { recurrenceUntil: "2027-03-31" } },
  );
  expect(checkValues(values({ recurrence: "weekly" }))).toMatchObject({
    draft: { recurrenceUntil: null },
  });
});

test("正しくない項目の理由を、まとめて返す", () => {
  expect(
    checkValues(
      values({
        title: " ",
        startDate: "",
        endTime: "",
        note: "あ".repeat(2001),
      }),
    ),
  ).toEqual({
    errors: {
      title: "予定名を入力してください",
      startDate: "開始日を正しく入力してください",
      endTime: "終了時刻を正しく入力してください",
      note: "メモは2000文字以内で入力してください",
    },
  });
});

test("カレンダーに出せない年の日付は保存しない", () => {
  expect(
    checkValues(values({ startDate: "0202-01-24", endDate: "0202-01-24" })),
  ).toEqual({
    errors: {
      startDate: "開始日を正しく入力してください",
      endDate: "終了日を正しく入力してください",
    },
  });
});
