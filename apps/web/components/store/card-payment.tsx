"use client";

import Script from "next/script";
import { useEffect, useId, useState } from "react";

import { payWithCard } from "@/app/(store)/pedido/[number]/actions";

type BrickFormData = {
  token: string;
  payment_method_id: string;
  installments: number;
  payer?: { email?: string; identification?: { type: string; number: string } };
};
type BrickController = { unmount: () => void };
type MercadoPagoInstance = {
  bricks: () => {
    create: (
      brick: "cardPayment",
      containerId: string,
      settings: {
        initialization: { amount: number; payer?: { email?: string } };
        customization?: { visual?: { style?: { theme?: string; customVariables?: Record<string, string> } } };
        callbacks: {
          onReady: () => void;
          onSubmit: (formData: BrickFormData, additionalData?: { paymentTypeId?: string }) => Promise<void>;
          onError: (error: unknown) => void;
        };
      },
    ) => Promise<BrickController>;
  };
};

declare global {
  interface Window {
    MercadoPago?: new (publicKey: string, options: { locale: string }) => MercadoPagoInstance;
  }
}

/** Formulario de tarjeta de Mercado Pago (Card Payment Brick). Los datos de la tarjeta nunca tocan nuestro servidor. */
export function CardPayment({
  publicKey,
  number,
  token,
  amountCents,
  email,
}: {
  publicKey: string;
  number: string;
  token: string;
  amountCents: number;
  email: string;
}) {
  const containerId = `card-brick-${useId().replace(/:/g, "")}`;
  const [sdkReady, setSdkReady] = useState(() => typeof window !== "undefined" && Boolean(window.MercadoPago));
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!sdkReady || !window.MercadoPago) return;
    let controller: BrickController | null = null;
    let cancelled = false;
    const mp = new window.MercadoPago(publicKey, { locale: "es-MX" });
    void mp
      .bricks()
      .create("cardPayment", containerId, {
        initialization: { amount: amountCents / 100, payer: { email } },
        customization: { visual: { style: { customVariables: { baseColor: "#FB7503", buttonTextColor: "#0B1B35" } } } },
        callbacks: {
          onReady: () => setLoading(false),
          onSubmit: async (formData, additionalData) => {
            const result = await payWithCard(number, token, {
              token: formData.token,
              paymentMethodId: formData.payment_method_id,
              paymentTypeId: additionalData?.paymentTypeId === "debit_card" ? "debit_card" : "credit_card",
              installments: Number(formData.installments) || 1,
              identification: formData.payer?.identification?.number ? formData.payer.identification : undefined,
            });
            setMessage(result.message);
            if (!result.ok) throw new Error(result.message);
          },
          onError: () => setMessage("No se pudo cargar el formulario de tarjeta. Recarga la página."),
        },
      })
      .then((created) => {
        if (cancelled) created.unmount();
        else controller = created;
      });
    return () => {
      cancelled = true;
      controller?.unmount();
    };
  }, [sdkReady, publicKey, containerId, amountCents, email, number, token]);

  return (
    <div className="flex flex-col gap-3">
      <Script
        src="https://sdk.mercadopago.com/js/v2"
        strategy="afterInteractive"
        onReady={() => setSdkReady(true)}
      />
      {loading ? <p className="text-sm text-pizarra">Cargando el formulario de tarjeta…</p> : null}
      <div id={containerId} />
      <p role="status" className="text-sm font-semibold">
        {message}
      </p>
    </div>
  );
}
