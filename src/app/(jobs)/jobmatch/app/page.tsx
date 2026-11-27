import OverviewClient from "@/modules/b2c/jobmatch/OverviewClient";

export default async function JobMatchAppPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ session?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="w-full">
      <OverviewClient sessionId={params.session} />
    </div>
  );
}
