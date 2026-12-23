import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { join } from "node:path";

const isFile = (path: string) =>
  !!statSync(path, { throwIfNoEntry: false })?.isFile();

/**
 * Resolves a manual URL the way Cloudflare's static assets do
 * (html_handling "auto-trailing-slash"), so both servers answer alike:
 * a folder is served at `<folder>/`, `x.html` at `x`, and the other
 * spellings redirect there. The manual's relative links rely on it.
 * Returns undefined when the manual has no such page.
 */
export function resolveManual(
  root: string,
  path: string,
): { file: string } | { redirect: string } | undefined {
  if (path !== "/manual" && !path.startsWith("/manual/")) return undefined;
  const at = (p: string) => join(root, p);
  if (path.endsWith("/index.html"))
    return isFile(at(path))
      ? { redirect: path.slice(0, -"index.html".length) }
      : undefined;
  if (path.endsWith(".html"))
    return isFile(at(path)) ? { redirect: path.slice(0, -5) } : undefined;
  if (path.endsWith("/")) {
    if (isFile(at(`${path}index.html`)))
      return { file: at(`${path}index.html`) };
    return isFile(at(`${path.slice(0, -1)}.html`))
      ? { redirect: path.slice(0, -1) }
      : undefined;
  }
  if (isFile(at(path))) return { file: at(path) };
  if (isFile(at(`${path}.html`))) return { file: at(`${path}.html`) };
  return isFile(at(`${path}/index.html`))
    ? { redirect: `${path}/` }
    : undefined;
}

/** CSP sources for a page's own inline scripts (the manual's search). */
export function inlineScriptSources(html: string): string {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(
      ([, code]) =>
        ` 'sha256-${createHash("sha256").update(code).digest("base64")}'`,
    )
    .join("");
}
