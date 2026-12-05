// The model of the architecture names the code as it is (#70): each component of docs/architecture/*.c4 names its
// files under `paths`, each file it names is there, and each module of src/ is named by one component.
// The tests under src/test/ are not components, as wb's tests/ are outside its src/.

import { strict as assert } from "node:assert";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(__dirname, "..", "..");

/** The files each component of a model names, from every `paths [ '…', … ]`. */
function namedPaths(model: string): string[] {
  const found: string[] = [];
  for (const block of model.matchAll(/paths\s*\[([^\]]*)\]/g)) {
    for (const part of block[1].matchAll(/'([^']*)'/g)) {
      found.push(part[1]);
    }
  }
  return found;
}

function modelText(): string {
  const folder = join(root, "docs", "architecture");
  if (!existsSync(folder)) {
    return "";
  }
  return readdirSync(folder)
    .filter((name) => name.endsWith(".c4"))
    .sort()
    .map((name) => readFileSync(join(folder, name), "utf8") + "\n")
    .join("");
}

/** Whether a file name is one of a module: what tsc compiles as TypeScript. */
function isModuleFile(name: string): boolean {
  return /\.(ts|tsx|mts|cts)$/.test(name);
}

/** Every module file under src/, except under src/test/, repo-relative with `/`. */
function modulesOfSrc(): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(join(root, dir))) {
      const path = `${dir}/${name}`;
      if (statSync(join(root, path)).isDirectory()) {
        if (path !== "src/test") {
          walk(path);
        }
      } else if (isModuleFile(name)) {
        out.push(path);
      }
    }
  };
  walk("src");
  return out.sort();
}

/** What is wrong between a model and the files: a module no component names, a path named twice, a path named
 * that is not there, or is there and is not a module. */
function faults(model: string, files: string[], exists: (path: string) => boolean): string[] {
  const count = new Map<string, number>();
  for (const path of namedPaths(model)) {
    count.set(path, (count.get(path) ?? 0) + 1);
  }
  const found: string[] = [];
  for (const file of files) {
    if (!count.has(file)) {
      found.push(`${file} belongs to no component`);
    }
  }
  for (const path of [...count.keys()].sort()) {
    const times = count.get(path) as number;
    if (times > 1) {
      found.push(`${path} is named by ${times} components`);
    }
    if (!exists(path)) {
      found.push(`${path} is named, and is not there`);
    } else if (!files.includes(path)) {
      found.push(`${path} is named, and is not a module of src/`);
    }
  }
  return found;
}

test("the model of docs/architecture/ names every module of src/ once and nothing that is not there", () => {
  const folder = join(root, "docs", "architecture");
  assert.ok(existsSync(folder), "docs/architecture/ is not there: there is no model");
  const found = faults(modelText(), modulesOfSrc(), (path) => existsSync(join(root, path)));
  assert.deepEqual(found, [], `docs/architecture/ and src/ differ:\n${found.join("\n")}`);
});

test("a module left out, named twice or gone is found", () => {
  const model =
    "a = component 'A' {\n  metadata {\n    paths ['src/a.ts', 'src/gone.ts']\n  }\n}\n" +
    "b = component 'B' {\n  metadata {\n    paths ['src/a.ts']\n  }\n}\n";
  const found = faults(model, ["src/a.ts", "src/new.ts"], (path) => path !== "src/gone.ts");
  assert.deepEqual(found, [
    "src/new.ts belongs to no component",
    "src/a.ts is named by 2 components",
    "src/gone.ts is named, and is not there",
  ]);
});

test("the project of docs/architecture/ is named vscode, as watchbill imports it", () => {
  const file = join(root, "docs", "architecture", "likec4.config.json");
  assert.ok(existsSync(file), "docs/architecture/likec4.config.json is not there");
  assert.equal(JSON.parse(readFileSync(file, "utf8")).name, "vscode");
});

test("a path named that is there and is not a module of src/ is found: a folder, a test, a file outside src/", () => {
  const model =
    "a = component 'A' {\n  metadata {\n    paths ['src/a.ts', 'src/panel', 'src/test/t.ts', 'README.md']\n  }\n}\n";
  const found = faults(model, ["src/a.ts"], () => true);
  assert.deepEqual(found, [
    "README.md is named, and is not a module of src/",
    "src/panel is named, and is not a module of src/",
    "src/test/t.ts is named, and is not a module of src/",
  ]);
});

test("the modules are the .ts, .tsx, .mts and .cts files, as tsc compiles them", () => {
  for (const name of ["a.ts", "a.tsx", "a.mts", "a.cts"]) {
    assert.ok(isModuleFile(name), `${name} is a module`);
  }
  for (const name of ["a.js", "a.json", "a.d.tsx.map", "README.md"]) {
    assert.ok(!isModuleFile(name), `${name} is not a module`);
  }
});
