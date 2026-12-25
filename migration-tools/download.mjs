// VHSlide migration download: fetch the split (version-2) export parts
// from a running Cloudflare deployment into a local directory that
// import.mjs accepts. Run it signed in as an operator: the session
// cookie is read from the VHSLIDE_COOKIE environment variable and is
// never written to disk.
//
// Usage: VHSLIDE_COOKIE='<cookie header>' node download.mjs <baseUrl> <outDir>
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const [baseUrl, outDir] = process.argv.slice(2);
const cookie = process.env.VHSLIDE_COOKIE;
if (!baseUrl || !outDir || !cookie) {
  console.error(
    "usage: VHSLIDE_COOKIE='<cookie header>' node download.mjs <baseUrl> <outDir>",
  );
  process.exit(2);
}
const base = baseUrl.replace(/\/$/, "");

async function fetchPart(path) {
  const response = await fetch(`${base}${path}`, {
    headers: { Cookie: cookie },
  });
  if (!response.ok)
    throw new Error(`${path}: HTTP ${response.status} ${await response.text()}`);
  return response.text();
}

mkdirSync(join(outDir, "decks"), { recursive: true });
const manifestText = await fetchPart("/api/stage1/operators/migration-export");
const manifest = JSON.parse(manifestText);
if (manifest.version !== 2 || !Array.isArray(manifest.deckIds))
  throw new Error("unexpected manifest (not a version-2 export)");
writeFileSync(join(outDir, "manifest.json"), manifestText);
console.log(`manifest: ${manifest.deckIds.length} decks`);

const directoryText = await fetchPart(
  "/api/stage1/operators/migration-export/directory",
);
const directoryPart = JSON.parse(directoryText);
if (Array.isArray(directoryPart.blobKeys)) {
  // Blob bodies are served one per request; merge them back into the
  // directory part so directory.json has the shape import.mjs expects.
  const blobData = {};
  for (const [index, key] of directoryPart.blobKeys.entries()) {
    const blobPart = JSON.parse(
      await fetchPart(
        `/api/stage1/operators/migration-export/blobs/${encodeURIComponent(key)}`,
      ),
    );
    if (blobPart.key !== key || typeof blobPart.data !== "string")
      throw new Error(`unexpected blob part for ${key}`);
    blobData[key] = blobPart.data;
    console.log(
      `blob ${index + 1}/${directoryPart.blobKeys.length} ${key}: ${(blobPart.data.length / 1024).toFixed(0)} KiB`,
    );
  }
  directoryPart.directory.blobData = blobData;
  delete directoryPart.blobKeys;
  writeFileSync(join(outDir, "directory.json"), JSON.stringify(directoryPart));
  console.log(
    `directory: ${(JSON.stringify(directoryPart).length / 1024).toFixed(0)} KiB (with ${Object.keys(blobData).length} blobs)`,
  );
} else {
  writeFileSync(join(outDir, "directory.json"), directoryText);
  console.log(`directory: ${(directoryText.length / 1024).toFixed(0)} KiB`);
}

for (const [index, deckId] of manifest.deckIds.entries()) {
  const text = await fetchPart(
    `/api/stage1/operators/migration-export/decks/${deckId}`,
  );
  const deckPart = JSON.parse(text);
  if (deckPart.room && Array.isArray(deckPart.room.assetIds)) {
    // Asset bodies are served one per request; merge them back so the
    // deck part has the shape import.mjs expects (room.assetData).
    const assetData = {};
    for (const [assetIndex, assetId] of deckPart.room.assetIds.entries()) {
      const assetPart = JSON.parse(
        await fetchPart(
          `/api/stage1/operators/migration-export/decks/${deckId}/assets/${encodeURIComponent(assetId)}`,
        ),
      );
      if (assetPart.assetId !== assetId || typeof assetPart.data !== "string")
        throw new Error(`unexpected asset part for deck ${deckId} asset ${assetId}`);
      assetData[assetId] = assetPart.data;
      console.log(
        `deck ${index + 1}/${manifest.deckIds.length} ${deckId} asset ${assetIndex + 1}/${deckPart.room.assetIds.length}: ${(assetPart.data.length / 1024).toFixed(0)} KiB`,
      );
    }
    deckPart.room.assetData = assetData;
    delete deckPart.room.assetIds;
    writeFileSync(
      join(outDir, "decks", `${deckId}.json`),
      JSON.stringify(deckPart),
    );
    console.log(
      `deck ${index + 1}/${manifest.deckIds.length} ${deckId}: ${(JSON.stringify(deckPart).length / 1024).toFixed(0)} KiB (with ${Object.keys(assetData).length} assets)`,
    );
  } else {
    writeFileSync(join(outDir, "decks", `${deckId}.json`), text);
    console.log(
      `deck ${index + 1}/${manifest.deckIds.length} ${deckId}: ${(text.length / 1024).toFixed(0)} KiB`,
    );
  }
}
console.log(`done: ${outDir}`);
