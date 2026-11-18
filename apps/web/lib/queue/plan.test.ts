import { describe, expect, it } from "vitest";

import { colorKey, formatHours, groupQueue, jobSeconds, missingColors, parseJobColors, type QueueJob } from "./plan";

const job = (id: string, colors: string[], extra: Partial<QueueJob> = {}): QueueJob => ({
  id,
  priority: 0,
  createdAt: `2026-11-17T10:0${id}:00Z`,
  estimatedSeconds: 1800,
  colors: colors.map((color_name) => ({ color_name })),
  ...extra,
});

describe("colorKey", () => {
  it("ignora orden, mayúsculas y repetidos", () => {
    expect(colorKey([{ color_name: "Rojo" }, { color_name: "negro" }, { color_name: "rojo" }])).toBe("negro + rojo");
  });
});

describe("missingColors", () => {
  it("compara sin importar mayúsculas", () => {
    expect(missingColors([{ color_name: "Rojo" }, { color_name: "Verde" }], ["rojo", "Negro"])).toEqual(["Verde"]);
  });
});

describe("groupQueue", () => {
  it("junta los trabajos con los mismos colores y pone primero lo que ya está cargado", () => {
    const groups = groupQueue([job("1", ["Verde"]), job("2", ["Rojo", "Negro"]), job("3", ["Negro", "Rojo"])], ["Rojo", "Negro"]);
    expect(groups.map((group) => group.key)).toEqual(["negro + rojo", "verde"]);
    expect(groups[0]?.jobs.map((item) => item.id)).toEqual(["2", "3"]);
    expect(groups[0]?.seconds).toBe(3600);
    expect(groups[1]?.missing).toEqual(["Verde"]);
  });

  it("dentro del grupo manda la prioridad y luego la antigüedad", () => {
    const groups = groupQueue([job("1", ["Rojo"]), job("2", ["Rojo"], { priority: 5 })], ["Rojo"]);
    expect(groups[0]?.jobs.map((item) => item.id)).toEqual(["2", "1"]);
  });

  it("usa una hora para trabajos sin rebanado", () => {
    expect(jobSeconds({ estimatedSeconds: null })).toBe(3600);
  });
});

describe("parseJobColors", () => {
  it("descarta entradas inválidas", () => {
    expect(parseJobColors([{ color_name: "Azul", grams: 3 }, { nope: 1 }, { color_name: " " }, "x"])).toEqual([{ color_name: "Azul", grams: 3 }]);
    expect(parseJobColors(null)).toEqual([]);
  });
});

describe("formatHours", () => {
  it("muestra minutos u horas", () => {
    expect(formatHours(900)).toBe("15 min");
    expect(formatHours(5400)).toBe("1.5 h");
    expect(formatHours(40 * 3600)).toBe("40 h");
  });
});
