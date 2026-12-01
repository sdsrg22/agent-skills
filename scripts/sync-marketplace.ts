// Regenerate .claude-plugin/marketplace.json from the folders under skills/, so
// adding a skill makes it installable on its own.
//
//   bun run marketplace          rewrite the file
//   bun run marketplace --check  fail if the file is out of date (used by CI)
//
// The marketplace lists one plugin that holds every skill ("agent-skills") plus
// one plugin per skill, each exposing only that skill's folder.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SKILLS_DIR = join(ROOT, "skills");
const OUT = join(ROOT, ".claude-plugin", "marketplace.json");

const ALL_PLUGIN = "agent-skills";

function describe(name: string): string {
  const text = readFileSync(join(SKILLS_DIR, name, "SKILL.md"), "utf8").replace(/\r\n/g, "\n");
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  if (!match) throw new Error(`${name}: SKILL.md has no YAML frontmatter`);
  const meta = Bun.YAML.parse(match[1]) as { description?: unknown };
  if (typeof meta.description !== "string" || meta.description.trim() === "") {
    throw new Error(`${name}: frontmatter "description" is missing or empty`);
  }
  // First sentence only: the full description is long and meant for skill matching.
  const first = meta.description.trim().split(/(?<=\.)\s/)[0];
  return first.length > 200 ? `${first.slice(0, 197)}...` : first;
}

const skills = readdirSync(SKILLS_DIR)
  .filter((n) => statSync(join(SKILLS_DIR, n)).isDirectory())
  .filter((n) => existsSync(join(SKILLS_DIR, n, "SKILL.md")))
  .sort();

if (skills.includes(ALL_PLUGIN)) throw new Error(`a skill cannot be named "${ALL_PLUGIN}"`);

const marketplace = {
  name: "agent-skills-marketplace",
  owner: { name: "riju.sds" },
  plugins: [
    {
      name: ALL_PLUGIN,
      source: "./",
      description: "Every skill in this repo's skills/ folder. Adding a skill folder adds it to the plugin.",
    },
    ...skills.map((name) => ({
      name,
      source: "./",
      description: describe(name),
      skills: [`./skills/${name}`],
    })),
  ],
};

const next = `${JSON.stringify(marketplace, null, 2)}\n`;
if (process.argv.includes("--check")) {
  const current = existsSync(OUT) ? readFileSync(OUT, "utf8").replace(/\r\n/g, "\n") : "";
  if (current !== next) {
    console.error("Error: .claude-plugin/marketplace.json is out of date. Run `bun run marketplace`.");
    process.exit(1);
  }
  console.log("marketplace.json is up to date");
} else {
  writeFileSync(OUT, next);
  console.log(`Wrote ${OUT} (${skills.length} skills)`);
}
