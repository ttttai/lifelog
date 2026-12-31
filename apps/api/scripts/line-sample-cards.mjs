// LINEでの見た目を確かめるための見本。名前、金額、予定は架空のもの。
const event = (title, date, startTime, color, memberName, endDate = date) => ({
  title,
  startDate: date,
  endDate,
  startTime,
  color,
  memberName,
});
const dentist = event("歯医者", "2027-01-12", "18:30", "blue", "たろう");
const rent = {
  title: "家賃の振込",
  dueDate: "2027-01-12",
  memberName: "はなこ",
};

export const sampleWeekly = {
  expense: 32400,
  difference: -4100,
  categories: [
    { name: "食費", amount: 14200 },
    { name: "日用品", amount: 8600 },
    { name: "外食", amount: 5400 },
  ],
  otherAmount: 4200,
  members: [
    { displayName: "たろう", expense: 18000 },
    { displayName: "はなこ", expense: 14400 },
  ],
  events: {
    items: [
      dentist,
      event("夕食の約束", "2027-01-15", "19:00", "orange", null),
      event("温泉旅行", "2027-01-16", null, "green", null, "2027-01-17"),
    ],
    omitted: 0,
  },
  todos: {
    items: [
      rent,
      {
        title: "旅行の荷物をまとめる",
        dueDate: "2027-01-15",
        memberName: null,
      },
    ],
    omitted: 0,
  },
};

export const sampleDaily = {
  date: "2027-01-12",
  events: { items: [dentist], omitted: 0 },
  todos: { items: [rent], omitted: 0 },
};
