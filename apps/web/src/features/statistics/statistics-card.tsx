import { SummaryCard } from "../../components/summary-card";

export function StatisticsCard() {
  return (
    <SummaryCard to="/statistics" label="統計">
      <span className="block text-xs/5 font-medium">月ごとの収支</span>
    </SummaryCard>
  );
}
