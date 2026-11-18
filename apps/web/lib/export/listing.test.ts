import { describe, expect, it } from "vitest";

import {
  buildListing,
  listingsToCsv,
  MERCADOLIBRE_TITLE_MAX,
  plainText,
  type ListingSource,
} from "./listing";

const source: ListingSource = {
  name: "Llavero con nombre",
  slug: "llavero-con-nombre",
  description: "## Tu nombre en un llavero\n\nHecho en **PLA**, ligero y resistente.",
  materials: "PLA mate",
  care: "Evita el sol directo.",
  leadTimeDays: 2,
  customizable: true,
  priceCents: 8950,
  sku: "LLAV-01",
  photoUrls: Array.from({ length: 12 }, (_, index) => `https://cdn.mx/${index}.jpg`),
  storeUrl: "https://tienda.mx/p/llavero-con-nombre",
};

describe("plainText", () => {
  it.each([
    ["**negritas** y _cursiva_", "negritas y cursiva"],
    ["# Título\ntexto", "Título\ntexto"],
    ["[enlace](https://x.mx) ![foto](a.png)", "enlace"],
  ])("%s", (input, expected) => {
    expect(plainText(input)).toBe(expected);
  });
});

describe("buildListing", () => {
  it("arma título, descripción, precio y hasta 10 fotos", () => {
    const listing = buildListing(source);
    expect(listing.title).toBe("Llavero con nombre personalizado impresión 3D");
    expect(listing.marketplaceTitle).toBe(
      "Llavero con nombre personalizado · impreso en 3D en México",
    );
    expect(listing.priceMxn).toBe("89.50");
    expect(listing.photos).toHaveLength(10);
    expect(listing.description).toContain("Tu nombre en un llavero");
    expect(listing.description).toContain("Tiempo de elaboración: 2 días hábiles.");
    expect(listing.description).not.toContain("**");
  });

  it("recorta el título de Mercado Libre en una palabra completa", () => {
    const listing = buildListing({
      ...source,
      name: "Cortador de galletas con forma de dinosaurio y pino navideño gigante",
    });
    expect(listing.title.length).toBeLessThanOrEqual(MERCADOLIBRE_TITLE_MAX);
    expect(listing.title.endsWith(" ")).toBe(false);
  });

  it("incluye la atribución CC BY", () => {
    expect(
      buildListing({ ...source, attribution: "Ana por MakerWorld (CC BY)" }).description,
    ).toContain("Diseño: Ana por MakerWorld (CC BY)");
  });
});

describe("listingsToCsv", () => {
  it("escapa comillas, comas y saltos de línea", () => {
    const csv = listingsToCsv([{ ...buildListing(source), title: 'Llavero "Ana", rojo' }]);
    const [header, row] = csv.replace("\uFEFF", "").split("\r\n");
    expect(header).toBe(
      "sku,titulo_mercadolibre,titulo_marketplace,precio_mxn,descripcion,fotos,url",
    );
    expect(row.startsWith('LLAV-01,"Llavero ""Ana"", rojo",')).toBe(true);
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });
});
