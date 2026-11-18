/**
 * Lee un STL (binario o ASCII) y calcula volumen y caja contenedora para la cotización
 * instantánea (§9.3). Puro: recibe bytes, no lee archivos. El análisis real lo hace el worker.
 */

export type MeshStats = {
  triangles: number;
  volumeMm3: number;
  bboxMm: { x: number; y: number; z: number };
};

function finish(triangles: number, volume: number, min: number[], max: number[]): MeshStats {
  const size = (axis: number) => (triangles > 0 ? Math.round((max[axis]! - min[axis]!) * 100) / 100 : 0);
  return { triangles, volumeMm3: Math.round(Math.abs(volume) * 100) / 100, bboxMm: { x: size(0), y: size(1), z: size(2) } };
}

function signedVolume(a: number[], b: number[], c: number[]) {
  return (
    (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6
  );
}

export function parseStl(bytes: Uint8Array): MeshStats {
  if (bytes.byteLength >= 84) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(80, true);
    if (84 + count * 50 === bytes.byteLength) return parseBinary(view, count);
  }
  return parseAscii(new TextDecoder().decode(bytes));
}

function parseBinary(view: DataView, count: number): MeshStats {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let volume = 0;
  for (let i = 0; i < count; i++) {
    const offset = 84 + i * 50 + 12;
    const vertices: number[][] = [];
    for (let v = 0; v < 3; v++) {
      const point = [0, 1, 2].map((axis) => view.getFloat32(offset + v * 12 + axis * 4, true));
      point.forEach((value, axis) => {
        min[axis] = Math.min(min[axis]!, value);
        max[axis] = Math.max(max[axis]!, value);
      });
      vertices.push(point);
    }
    volume += signedVolume(vertices[0]!, vertices[1]!, vertices[2]!);
  }
  return finish(count, volume, min, max);
}

function parseAscii(text: string): MeshStats {
  if (!/^\s*solid/i.test(text)) throw new Error("El archivo no parece un STL: no empieza con «solid» ni tiene el tamaño de un STL binario.");
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const pattern = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;
  const vertices: number[][] = [];
  let volume = 0;
  let triangles = 0;
  for (const match of text.matchAll(pattern)) {
    const point = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (point.some((value) => !Number.isFinite(value))) throw new Error("El STL tiene coordenadas que no son números.");
    point.forEach((value, axis) => {
      min[axis] = Math.min(min[axis]!, value);
      max[axis] = Math.max(max[axis]!, value);
    });
    vertices.push(point);
    if (vertices.length === 3) {
      volume += signedVolume(vertices[0]!, vertices[1]!, vertices[2]!);
      triangles++;
      vertices.length = 0;
    }
  }
  return finish(triangles, volume, min, max);
}
