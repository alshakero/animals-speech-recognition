import { Suspense } from "react";
import { PhoneController } from "@/components/phone-controller";

export default function PhonePage() {
  return (
    <Suspense fallback={<main className="phone-page" />}>
      <PhoneController />
    </Suspense>
  );
}
