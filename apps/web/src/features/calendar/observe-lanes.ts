// 段の高さと間隔は幅によって変わるので、CSSで決めた値を読む。
function countLanes(element: HTMLElement) {
  const { gridAutoRows, rowGap } = getComputedStyle(element);
  const gap = Number.parseFloat(rowGap);
  return Math.floor(
    (element.clientHeight + gap) / (Number.parseFloat(gridAutoRows) + gap),
  );
}

/** 要素に入る段の数を知らせる。返した関数は、段を並べる要素のrefに渡す。 */
export const observeLanes =
  (onChange: (lanes: number) => void) => (element: HTMLElement | null) => {
    if (!element) return;
    const measure = () => onChange(countLanes(element));
    // 帯のない画面が一瞬見えないように、最初は描かれる前に測る。
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  };
