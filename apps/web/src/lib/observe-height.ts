/** 高さを知らせる。返した関数は、測る要素のrefに渡す。 */
export const observeHeight =
  (onChange: (height: number) => void) => (element: HTMLElement | null) => {
    if (!element) return;
    const measure = () => onChange(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  };
