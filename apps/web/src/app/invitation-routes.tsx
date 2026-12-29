import { useParams } from "@tanstack/react-router";
import { useMe } from "../features/auth/use-me";
import { InvitationScreen } from "../features/groups/invitation-screen";
import { LogoutSection } from "./logout-section";

export function Invitation() {
  const { token } = useParams({ from: "/invite/$token" });
  const me = useMe();
  if (!me.data) return null;
  return (
    <InvitationScreen
      key={token}
      token={token}
      hasGroup={me.data.group !== null}
      logout={<LogoutSection />}
    />
  );
}
