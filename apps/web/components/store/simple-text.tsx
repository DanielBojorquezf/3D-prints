/**
 * Texto editable del admin con un formato mínimo: párrafos separados por línea en blanco,
 * «## » para subtítulos y «- » para listas. Se pinta como texto, nunca como HTML.
 */
export function SimpleText({ source }: { source: string }) {
  const blocks = source.replace(/\r\n/g, "\n").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      {blocks.map((block, index) => {
        if (block.startsWith("## ")) {
          return (
            <h2 key={index} className="mt-6 text-xl font-semibold">
              {block.slice(3)}
            </h2>
          );
        }
        const lines = block.split("\n");
        if (lines.every((line) => line.startsWith("- "))) {
          return (
            <ul key={index} className="flex list-disc flex-col gap-1.5 pl-6">
              {lines.map((line, i) => (
                <li key={i}>{line.slice(2)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={index} className="max-w-[68ch]">
            {lines.join(" ")}
          </p>
        );
      })}
    </div>
  );
}