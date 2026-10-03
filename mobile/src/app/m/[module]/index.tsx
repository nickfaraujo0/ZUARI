import { Stack, useLocalSearchParams } from "expo-router";
import { ModuleList } from "@/components/module-list";

const TITLES: Record<string, string> = { projects: "Projects", tasks: "Tasks", procurement: "Procurement", expenses: "Expenses", bills: "Contractor bills", "change-orders": "Change orders", rfis: "RFIs", issues: "Issues", approvals: "Approvals", budget: "Budget", materials: "Materials", inventory: "Tools & equipment", documents: "Documents" };

export default function ModuleScreen() {
  const { module } = useLocalSearchParams<{ module: string }>();
  return <><Stack.Screen options={{ title: TITLES[module] ?? "ZUARI" }} /><ModuleList module={module} /></>;
}
