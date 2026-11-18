import { describe, expect, it } from "vitest";

import { parseStl } from "./stl";

/** Cubo de `size` mm con 12 triángulos orientados hacia afuera. */
function cubeTriangles(size: number) {
  const s = size;
  const p = (x: number, y: number, z: number) => [x * s, y * s, z * s];
  const quads = [
    [p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)],
    [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)],
    [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)],
    [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)],
    [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)],
    [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)],
  ];
  return quads.flatMap(([a, b, c, d]) => [
    [a!, b!, c!],
    [a!, c!, d!],
  ]);
}

function binaryStl(triangles: number[][][]) {
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  view.setUint32(80, triangles.length, true);
  triangles.forEach((triangle, i) => {
    triangle.forEach((vertex, v) => vertex.forEach((value, axis) => view.setFloat32(84 + i * 50 + 12 + v * 12 + axis * 4, value, true)));
  });
  return new Uint8Array(buffer);
}

function asciiStl(triangles: number[][][]) {
  const facets = triangles
    .map((triangle) => `facet normal 0 0 0\nouter loop\n${triangle.map((v) => `vertex ${v.join(" ")}`).join("\n")}\nendloop\nendfacet`)
    .join("\n");
  return new TextEncoder().encode(`solid cubo\n${facets}\nendsolid cubo\n`);
}

describe("parseStl", () => {
  it.each([
    ["binario", binaryStl(cubeTriangles(20))],
    ["ASCII", asciiStl(cubeTriangles(20))],
  ])("mide un cubo de 20 mm en %s", (_kind, bytes) => {
    expect(parseStl(bytes)).toEqual({ triangles: 12, volumeMm3: 8000, bboxMm: { x: 20, y: 20, z: 20 } });
  });

  it("rechaza lo que no es STL", () => {
    expect(() => parseStl(new TextEncoder().encode("hola"))).toThrow(/no parece un STL/);
  });
});
