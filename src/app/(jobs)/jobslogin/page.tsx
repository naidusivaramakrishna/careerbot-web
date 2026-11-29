import { Suspense } from "react";
import JobsContents from "@/modules/b2c/jobs/components/JobsContents";

export default function JobsLoginPage() {
  return (
    <Suspense fallback={null}>
      <JobsContents />
    </Suspense>
  );
}
