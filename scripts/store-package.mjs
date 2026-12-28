// Packs the Store build of the desktop app into an .msix (docs/store-release.md). Windows only: it needs the Windows SDK.
//
//   npx tauri build --no-bundle --ci -- --no-default-features --features store
//   node scripts/store-package.mjs [version, such as 0.2.4]
//
// Without a version it takes the one in tauri.conf.json. The package is not signed: the Store signs it.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { storeVersion } from "./store-version.mjs";

const TAURI = fileURLToPath(new URL("../src-tauri", import.meta.url));
const OUT = join(TAURI, "target", "store");
const LAYOUT = join(OUT, "layout");
const EXE = "axiis-desktop.exe";

function sdkTool(name) {
  const root = "C:/Program Files (x86)/Windows Kits/10/bin";
  const versions = existsSync(root) ? readdirSync(root).filter((v) => existsSync(join(root, v, "x64", name))) : [];
  const newest = versions.sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
  if (!newest) throw new Error(`${name} is not here. Install the Windows SDK.`);
  return join(root, newest, "x64", name);
}

/** The icon at every size the package names. The tile leaves the icon room; everywhere else it fills the square. */
async function drawAssets(dir) {
  const icon = join(TAURI, "icons", "icon.png");
  const draw = (size, file) => sharp(icon).resize(size, size).png().toFile(join(dir, `${file}.png`));
  const tile = async (size, file) => {
    const inner = Math.round(size * 0.5);
    const edge = Math.floor((size - inner) / 2);
    const clear = { r: 0, g: 0, b: 0, alpha: 0 };
    await sharp(icon).resize(inner, inner).extend({ top: edge, left: edge, bottom: size - inner - edge, right: size - inner - edge, background: clear }).png().toFile(join(dir, `${file}.png`));
  };
  await Promise.all([
    draw(50, "StoreLogo.scale-100"),
    draw(100, "StoreLogo.scale-200"),
    draw(44, "Square44x44Logo.scale-100"),
    draw(88, "Square44x44Logo.scale-200"),
    tile(150, "Square150x150Logo.scale-100"),
    tile(300, "Square150x150Logo.scale-200"),
    // Without these the taskbar draws the icon small, on a square of the accent colour.
    ...[16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256].flatMap((s) =>
      ["", "_altform-unplated", "_altform-lightunplated"].map((form) => draw(s, `Square44x44Logo.targetsize-${s}${form}`)),
    ),
  ]);
}

const version = storeVersion(process.argv[2] ?? JSON.parse(readFileSync(join(TAURI, "tauri.conf.json"), "utf8")).version);
const built = join(TAURI, "target", "release", EXE);
if (!existsSync(built)) throw new Error(`Build the app first: ${built} is not there.`);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(LAYOUT, "Assets"), { recursive: true });
cpSync(built, join(LAYOUT, EXE));
await drawAssets(join(LAYOUT, "Assets"));
const manifest = join(LAYOUT, "AppxManifest.xml");
writeFileSync(manifest, readFileSync(join(TAURI, "store", "AppxManifest.xml"), "utf8").replace("{{VERSION}}", version));

const run = (tool, args) => execFileSync(sdkTool(tool), args, { stdio: ["ignore", "ignore", "inherit"] });
const config = join(OUT, "priconfig.xml");
run("makepri.exe", ["createconfig", "/cf", config, "/dq", "en-US", "/o"]);
// One package holds every size, so the index is not split into one file for each.
writeFileSync(config, readFileSync(config, "utf8").replace(/<packaging>[\s\S]*?<\/packaging>/, ""));
run("makepri.exe", ["new", "/pr", LAYOUT, "/cf", config, "/mn", manifest, "/of", join(LAYOUT, "resources.pri"), "/o"]);

const target = join(OUT, `Axiis_${version}_x64.msix`);
execFileSync(sdkTool("makeappx.exe"), ["pack", "/d", LAYOUT, "/p", target, "/o"], { stdio: ["ignore", "inherit", "inherit"] });
console.log(target);
