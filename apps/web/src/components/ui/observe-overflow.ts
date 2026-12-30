/** 中身が縦にはみ出しているかを知らせる。返した関数は、スクロールする要素のrefに渡す。
    中身の大きさの変化もわかるように、すぐ下の要素は増やしたり減らしたりしない。 */
export const observeOverflow =
  (onChange: (overflows: boolean) => void) => (element: HTMLElement | null) => {
    if (!element) return;
    const measure = () => onChange(element.scrollHeight > element.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => observer.disconnect();
  };
