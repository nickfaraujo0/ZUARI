// Fails if an enum in src/enums.ts has drifted from zuari/prisma/schema.prisma.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const schema = readFileSync(fileURLToPath(new URL("../../zuari/prisma/schema.prisma", root)), "utf8");
const src = readFileSync(fileURLToPath(new URL("src/enums.ts", root)), "utf8");

const prisma = Object.fromEntries(
  [...schema.matchAll(/^enum (\w+) \{([^}]*)\}/gm)].map(([, name, body]) => [name, body.split("\n").map((l) => l.trim()).filter(Boolean)]),
);
// Pull the Prisma name → constant name pairs out of the PRISMA_ENUMS map, then the constant's literal values.
const map = [...src.match(/PRISMA_ENUMS = \{([^}]*)\}/)[1].matchAll(/(\w+): (\w+)/g)];
let bad = 0;
for (const [, enumName, constName] of map) {
  const values = [...src.match(new RegExp(`${constName} = \\[([^\\]]*)\\]`))[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const want = prisma[enumName];
  if (!want) { console.error(`✗ ${enumName}: not found in schema.prisma`); bad++; continue; }
  if (want.join() !== values.join()) { console.error(`✗ ${enumName}: prisma [${want}] ≠ shared [${values}]`); bad++; }
  else console.log(`✓ ${enumName}`);
}
process.exit(bad ? 1 : 0);
