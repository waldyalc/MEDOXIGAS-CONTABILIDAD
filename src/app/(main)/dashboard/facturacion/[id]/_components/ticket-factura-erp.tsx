"use client";

import { TicketPos } from "@/components/pos/ticket-pos";
import type { TicketPOSPayload } from "@/lib/pos/impresion";

export function TicketFacturaErp({ payload }: { readonly payload: TicketPOSPayload }) {
  return <TicketPos payload={payload} />;
}
