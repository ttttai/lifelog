import type { Group } from "@lifelog/contract";
import { Screen } from "../../components/screen";

const colorClasses: Record<Group["members"][number]["color"], string> = {
  blue: "text-member-blue",
  rose: "text-member-rose",
};

export function GroupHome({ group }: { group: Group }) {
  return (
    <Screen>
      <h1 className="text-2xl font-bold wrap-anywhere">{group.name}</h1>
      <ul className="mt-4 flex flex-col gap-2 font-bold">
        {group.members.map((member) => (
          <li key={member.id} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-2.5 shrink-0 rounded-full bg-current ${colorClasses[member.color]}`}
            />
            <span className={`wrap-anywhere ${colorClasses[member.color]}`}>
              {member.displayName}
            </span>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
