import { strict as assert } from "node:assert";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { FORGES, readRow, TRACKERS } from "../wb/forges";
import { remoteRepository, sameRepository } from "../wb/intake";

// #122, the third round (the owner, 2026-12-13, forge-neutral; the [session] Deviations 5 and 7): a forge's name is
// written in one table, src/wb/forges.ts, and in the `when` of package.json's menu items, which VS Code reads as written.
// Each entry is a tracker word and, where there is one, the forge's extension: its id, its issue view, its change view,
// the context of its issue rows, and how a row's number, title, folder and repository are read. A row of the forge's
// view is taken only where its own repository is one of the repository's remotes.

const root = join(__dirname, "..", "..");

/** Every file under src/, repo-relative with `/`. */
function filesOfSrc(): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(join(root, dir))) {
      const path = `${dir}/${name}`;
      if (statSync(join(root, path)).isDirectory()) {
        walk(path);
      } else {
        out.push(path);
      }
    }
  };
  walk("src");
  return out.sort();
}

/** The names the table writes: each tracker word, and each extension's id and views. */
function forgeNames(): string[] {
  return FORGES.flatMap((f) => [f.tracker, ...(f.extension ? [f.extension.id, f.extension.issueView, f.extension.changeView] : [])]);
}

test("#122: the table holds two trackers, the first with its extension, the second with none (deviation 5)", () => {
  assert.equal(FORGES.length, 2);
  assert.ok(FORGES[0].extension, "the first entry has its extension");
  assert.equal(FORGES[1].extension, undefined);
  assert.deepEqual(TRACKERS, FORGES.map((f) => f.tracker));
  for (const f of FORGES) {
    assert.match(f.tracker, /^[a-z][a-z0-9-]*$/, f.tracker);
  }
  const ext = FORGES[0].extension!;
  assert.match(ext.id, /^[^.\s]+\.[^.\s]+$/, ext.id);
  assert.notEqual(ext.issueView, ext.changeView);
  assert.ok(ext.rowContext.startsWith("/") && ext.rowContext.endsWith("/"), ext.rowContext);
});

test("#122: no forge's name is written in any file of src/ but the table: tracker words, extension ids, view ids (deviation 5)", () => {
  const names = forgeNames().map((n) => n.toLowerCase());
  assert.ok(names.length >= 5, names.join(","));
  const found: string[] = [];
  for (const file of filesOfSrc()) {
    if (file === "src/wb/forges.ts") {
      continue;
    }
    const text = readFileSync(join(root, file), "utf8").toLowerCase();
    for (const name of names) {
      if (text.includes(name)) {
        found.push(`${file}: ${name}`);
      }
    }
  }
  assert.deepEqual(found, []);
});

// ---------------------------------------------------------------------------------------------------------------------
// The repository a remote names, and a row's (f8)

test("#122: a remote's address is read to its host and path, in each form git writes it (f8)", () => {
  const want = { host: "forge.example", path: "acme/brake-controller" };
  for (const url of [
    "git@forge.example:acme/brake-controller.git",
    "git@forge.example:acme/brake-controller",
    "forge.example:acme/brake-controller.git",
    "https://forge.example/acme/brake-controller",
    "https://forge.example/acme/brake-controller.git",
    "https://forge.example/acme/brake-controller/",
    "https://someone@forge.example/acme/brake-controller.git",
    "ssh://git@forge.example/acme/brake-controller",
    "ssh://git@forge.example:2222/acme/brake-controller.git",
    "git://forge.example/acme/brake-controller.git",
    "https://Forge.Example/Acme/Brake-Controller.git",
  ]) {
    assert.deepEqual(remoteRepository(url), want, url);
  }
});

test("#122: a remote that names no repository on a host reads as none (f8)", () => {
  for (const url of ["", "/srv/git/brake.git", "../brake", "file:///srv/git/acme/brake.git", "https://forge.example/brake", "not a url"]) {
    assert.equal(remoteRepository(url), undefined, url);
  }
});

test("#122: a row's repository is the remote's where host and path agree, case aside; a row with no host agrees on the path (f8)", () => {
  const remote = { host: "forge.example", path: "acme/brake-controller" };
  assert.ok(sameRepository({ host: "forge.example", path: "acme/brake-controller" }, remote));
  assert.ok(sameRepository({ path: "acme/brake-controller" }, remote));
  assert.ok(!sameRepository({ host: "forge.example", path: "acme/other" }, remote));
  assert.ok(!sameRepository({ host: "elsewhere.example", path: "acme/brake-controller" }, remote));
});

test("#122: the first extension's row gives its repository from its remote, or from its web address, also on the issue inside (f8)", () => {
  assert.deepEqual(readRow({ number: 42, remote: { host: "forge.example", owner: "Acme", repositoryName: "Brake-Controller" } }).repository, {
    host: "forge.example",
    path: "acme/brake-controller",
  });
  assert.deepEqual(readRow({ number: 42, remote: { owner: "acme", repositoryName: "brake-controller" } }).repository, {
    path: "acme/brake-controller",
  });
  assert.deepEqual(readRow({ number: 42, html_url: "https://forge.example/other/x/issues/42" }).repository, {
    host: "forge.example",
    path: "other/x",
  });
  assert.deepEqual(readRow({ issue: { number: 42, html_url: "https://forge.example/other/x/issues/42" } }).repository, {
    host: "forge.example",
    path: "other/x",
  });
});

test("#122: a row's repository that cannot be read, or is read two ways that differ, reads as none, and never throws (f8)", () => {
  const throws = {
    number: 42,
    get remote(): unknown {
      throw new Error("disposed");
    },
    get html_url(): unknown {
      throw new Error("disposed");
    },
  };
  for (const row of [
    undefined,
    { number: 42 },
    { number: 42, remote: { owner: "acme" } },
    { number: 42, remote: { owner: 7, repositoryName: "x" } },
    { number: 42, html_url: "not a url" },
    { number: 42, html_url: "https://forge.example/acme" },
    { number: 42, remote: { owner: "acme", repositoryName: "brake-controller" }, html_url: "https://forge.example/other/x/issues/42" },
    throws,
  ]) {
    assert.equal(readRow(row).repository, undefined, row === throws ? "getters that throw" : JSON.stringify(row));
  }
});
