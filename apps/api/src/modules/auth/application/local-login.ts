// ローカルの仮ログインで使える利用者。
export const localLoginUsers = [
  { email: "user1@example.com", label: "開発用1" },
  { email: "user2@example.com", label: "開発用2" },
  { email: "user3@example.com", label: "開発用3" },
];

export function findLocalLoginUser(email: string) {
  const normalized = email.toLowerCase();
  return localLoginUsers.find((user) => user.email === normalized);
}
