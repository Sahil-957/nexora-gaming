import { Suspense } from "react";
import { io } from "next/cache";
import { FloorConcept } from "@/components/concepts/floor-concept";
import { getConceptData } from "@/components/concepts/data";

export default function Page() {
  return (
    <Suspense fallback={<div className="grid min-h-svh place-items-center text-muted-foreground">Loading…</div>}>
      <Loader />
    </Suspense>
  );
}

/** Availability depends on today's date, so the concept renders at request time. */
async function Loader() {
  await io();
  return <FloorConcept {...(await getConceptData())} />;
}
