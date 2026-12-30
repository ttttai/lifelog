/** ページを離れる操作。jsdomでは動かないので、テストで差し替えられるようにまとめる。 */
export const leavePage = {
  reload: () => window.location.reload(),
  goTo: (url: string) => window.location.assign(url),
};
