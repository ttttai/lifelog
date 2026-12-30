/** 画面が変わったことがキーボードや読み上げでもわかるように、画面の見出しに移る。 */
export function focusHeading() {
  const heading = document.querySelector("h1");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}
