import { OrderSlip } from "@/components/projects/OrderSlip";

export default async function OrderSlipPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return <OrderSlip projectId={Number(params.id)} />;
}
