// Run from any directory. The output is a standalone local gallery outside site/.
const fs = require("node:fs");
const path = require("node:path");
const { Script } = require("node:vm");

const out = path.join(__dirname, "dist");
const source = (name) =>
  fs.readFileSync(path.join(__dirname, "src", name), "utf8").replace(/\r\n/g, "\n");
const scenes = {
  Mist: {
    description:
      "A winding trail fades into dense mountain fog. A weathered sign on the right points home.",
    layers: ["trail", "Mist"],
  },
  Lake: {
    description:
      "The sun or the moon sits between two fours above a mountain lake. A wooden walkway ends over the lake. The sign on your left points home.",
    layers: ["ripples", "ice", "Lake"],
  },
  Whiteout: {
    description: "A narrow road disappears in a white mountain pass. A sign on your right points home.",
    layers: ["trail", "Whiteout"],
  },
};

function terrain(name, size) {
  const bytes = fs.readFileSync(path.join(__dirname, "terrain", name + ".bin"));
  if (bytes.length !== size) throw new Error("Unexpected terrain dimensions for " + name);
  return JSON.stringify(bytes.toString("base64"));
}

function layer(name) {
  let js = source(name + ".js");
  if (name === "Mist") {
    js = js
      .replace("WIDE_TERRAIN", terrain("wide", 460 * 271))
      .replace("TALL_TERRAIN", terrain("narrow", 215 * 424));
  }
  return "// src/" + name + ".js\n" + js;
}

// Keep one private scope per document. No network or module loader on file://.
function writePage(name, template, layers) {
  const js = ["(() => {", '"use strict";', ...layers.map(layer), "})();"].join("\n");
  new Script(js, { filename: name + ".js" });
  if (!template.includes("<!-- scripts -->") || /<\/script/i.test(js)) {
    throw new Error("Cannot safely inline scripts into " + name);
  }
  const html = template.replace("<!-- scripts -->", () => "<script>\n" + js + "\n    </script>");
  fs.writeFileSync(path.join(out, name + ".html"), html);
}

fs.mkdirSync(out, { recursive: true });
const shared = ["core", "calendar", "weather", "trees", "birds"];
for (const [name, { layers, description }] of Object.entries(scenes)) {
  const template = source("frame.html")
    .replaceAll("SCENE_NAME", name)
    .replace("SCENE_COLOR", name === "Whiteout" ? "#f1ede4" : "#080808")
    .replace("SCENE_DESCRIPTION", description);
  writePage(name, template, [...shared, ...layers, "sign", "main"]);
}
writePage("Year", source("year.html"), ["calendar", "year"]);
fs.writeFileSync(path.join(out, "index.html"), source("index.html"));
fs.cpSync(path.join(__dirname, "preview"), path.join(out, "preview"), { recursive: true });
console.log("Open " + path.join(out, "index.html"));
