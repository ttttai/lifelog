/**
 * 試し直して読み込めると、押したボタンが消えるので、moveFocusで移す。
 * 待つ間にほかへ移っていれば、動かさない。
 */
export async function retryWithFocus(
  retry: () => Promise<{ isError: boolean }>,
  moveFocus: () => void,
) {
  const pressed = document.activeElement;
  const { isError } = await retry();
  const current = document.activeElement;
  if (!isError && (current === pressed || current === document.body)) {
    moveFocus();
  }
}
