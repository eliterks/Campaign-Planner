import { BriefForm } from "@/components/brief-form";
import { plannerPage } from "@/components/page-user";

export default function NewCampaign() {
  return plannerPage(async () => (
    <section className="panel">
      <h1>New campaign brief</h1>
      <BriefForm />
    </section>
  ));
}
