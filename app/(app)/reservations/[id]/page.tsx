import { redirect } from "next/navigation";

export default async function ReservationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/reservations/${id}/edit`);
}
