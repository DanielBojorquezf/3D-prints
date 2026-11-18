"use client";

import { useState, useTransition } from "react";

import { generatePaymentTicket } from "@/app/(store)/pedido/[number]/actions";

export function PaymentTicketButton({ number, token }: { number: string; token: string }) {
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await generatePaymentTicket(number, token);
            setMessage(result.message);
          })
        }
        className="inline-flex h-12 items-center rounded-pill bg-cobalto px-5 font-semibold text-blanco disabled:opacity-50"
      >
        {pending ? "Generando ficha…" : "Generar ficha de pago"}
      </button>
      <p role="status" className="text-sm">
        {message}
      </p>
    </div>
  );
}
