import type { FixedCost as FixedCostResponse } from "@lifelog/contract";
import { type FixedCost, splitFrom } from "@lifelog/domain";

/** 分け方を、支出と同じ形にする。 */
export const toFixedCostResponse = ({
  revisions,
  ...cost
}: FixedCost): FixedCostResponse => ({
  ...cost,
  revisions: revisions.map(({ splitMethod, ...revision }) => ({
    ...revision,
    split: splitFrom(splitMethod, revision.shares),
  })),
});
