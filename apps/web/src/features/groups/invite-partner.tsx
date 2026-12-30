import { createContext, type ReactNode, useContext, useState } from "react";
import { flushSync } from "react-dom";
import { useCreateInvitation } from "./use-create-invitation";

type InvitePartner = {
  groupId: string | undefined;
  invitation: ReturnType<typeof useCreateInvitation>;
  start: (groupId: string) => void;
};

const InvitePartnerContext = createContext<InvitePartner | null>(null);

// グループを作る画面と招待の画面をまたいでリンクを持つ。再読み込みすると消える。
export function InvitePartnerProvider({ children }: { children: ReactNode }) {
  const [groupId, setGroupId] = useState<string>();
  const invitation = useCreateInvitation();
  const start = (id: string) => {
    // 直後に移る画面が、始める前の状態を見ないようにする。
    flushSync(() => setGroupId(id));
    invitation.mutate(id);
  };
  return (
    <InvitePartnerContext value={{ groupId, invitation, start }}>
      {children}
    </InvitePartnerContext>
  );
}

export function useInvitePartner() {
  const value = useContext(InvitePartnerContext);
  if (!value) {
    throw new Error("InvitePartnerProviderがありません");
  }
  return value;
}
