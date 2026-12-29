import { Switch as RadixSwitch } from "radix-ui";

export function Switch({
  id,
  checked,
  readOnly,
  onChange,
}: {
  id: string;
  checked: boolean;
  /** 変えられない間。フォーカスは外さない。 */
  readOnly?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <RadixSwitch.Root
      id={id}
      checked={checked}
      aria-disabled={readOnly || undefined}
      onCheckedChange={onChange}
      // 文字を大きくしてもつまみがはみ出さないように、大きさはすべてremにする。見た目より広い範囲で押せる。
      className="relative h-[1.625rem] w-11 shrink-0 cursor-pointer rounded-full bg-[#d1d5db] outline-offset-2 before:absolute before:-inset-x-1 before:-inset-y-2.5 focus-visible:outline-2 focus-visible:outline-link data-[state=checked]:bg-ink motion-safe:transition-colors"
    >
      <RadixSwitch.Thumb className="block size-5 translate-x-[0.1875rem] rounded-full bg-white data-[state=checked]:translate-x-[1.3125rem] motion-safe:transition-transform" />
    </RadixSwitch.Root>
  );
}
