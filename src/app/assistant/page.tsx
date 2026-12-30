import { Assistant } from "@/components/assistant";
import { plannerPage } from "@/components/page-user";

export default function AssistantPage() {
  return plannerPage(async () => <Assistant />);
}
