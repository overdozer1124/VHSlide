// VHSlide LessonSpec engine (standalone distribution). Build d5882de589db.

// tools/lessonspec/cli.ts
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

// src/lessonEngine/types.ts
var LESSONSPEC_FORMAT = "vhslide-lessonspec";
var LESSONSPEC_VERSION = 1;
var LESSON_FORMAT = "vhslide-lesson";
var ENGINE_VERSION = "1.0.0";
var BLOCK_TYPES = [
  "title",
  "heading",
  "body",
  "question",
  "checks",
  "chart",
  "image",
  "boxes",
  "worksheet"
];
var LessonSpecError = class extends Error {
  errors;
  constructor(errors) {
    super(errors.map((e) => e.message).join("\n"));
    this.name = "LessonSpecError";
    this.errors = errors;
  }
};

// src/lessonEngine/normalize.ts
var MAX_SPEC_BYTES = 5e6;
function looksTruncated(text) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (const ch of text) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") depth--;
  }
  return inString || depth > 0;
}
function parseSpecText(raw) {
  const warnings = [];
  let text = raw.trim();
  if (new TextEncoder().encode(text).length > MAX_SPEC_BYTES)
    throw new LessonSpecError([
      {
        code: "SPEC_TOO_LARGE",
        path: "",
        message: "\u30B9\u30DA\u30C3\u30AF\u304C\u5927\u304D\u3059\u304E\u307E\u3059\uFF085MB\u307E\u3067\uFF09\u3002",
        aiHint: "The spec text exceeds 5MB. Split the lesson or remove embedded data."
      }
    ]);
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first > 0 || last >= 0 && last < text.length - 1) {
    if (first >= 0 && last > first) {
      text = text.slice(first, last + 1);
      warnings.push("JSON\u306E\u524D\u5F8C\u306B\u3042\u3063\u305F\u6587\u7AE0\u3084\u30B3\u30FC\u30C9\u30D5\u30A7\u30F3\u30B9\u3092\u53D6\u308A\u9664\u304D\u307E\u3057\u305F\u3002");
    }
  }
  const attempts = [
    { label: "", apply: (t) => t },
    {
      label: "\u672B\u5C3E\u306E\u30AB\u30F3\u30DE\u3092\u53D6\u308A\u9664\u304D\u307E\u3057\u305F\u3002",
      apply: (t) => t.replace(/,\s*([}\]])/g, "$1")
    },
    {
      label: "\u5168\u89D2\u306E\u5F15\u7528\u7B26\u3092\u534A\u89D2\u306B\u76F4\u3057\u307E\u3057\u305F\u3002",
      apply: (t) => t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    },
    {
      label: "\u672B\u5C3E\u306E\u30AB\u30F3\u30DE\u3092\u53D6\u308A\u9664\u304D\u3001\u5168\u89D2\u306E\u5F15\u7528\u7B26\u3092\u534A\u89D2\u306B\u76F4\u3057\u307E\u3057\u305F\u3002",
      apply: (t) => t.replace(/,\s*([}\]])/g, "$1").replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    }
  ];
  let lastError;
  for (const attempt of attempts) {
    try {
      const value = JSON.parse(attempt.apply(text));
      if (attempt.label) warnings.push(attempt.label);
      return { value, warnings };
    } catch (error2) {
      lastError = error2;
    }
  }
  const truncated = looksTruncated(text);
  const error = truncated ? {
    code: "OUTPUT_TRUNCATED",
    path: "",
    message: "\u6587\u7AE0\u306E\u672B\u5C3E\u304C\u9014\u4E2D\u3067\u5207\u308C\u3066\u3044\u308B\u3088\u3046\u3067\u3059\u3002\u30D5\u30A1\u30A4\u30EB\u5168\u4F53\u3092\u3082\u3046\u4E00\u5EA6\u51FA\u529B\u3057\u3066\u3082\u3089\u3063\u3066\u304F\u3060\u3055\u3044\u3002",
    aiHint: "The JSON appears truncated (unbalanced braces or an unterminated string). Output the complete file again without shortening it."
  } : {
    code: "SPEC_PARSE_ERROR",
    path: "",
    message: "JSON\u3068\u3057\u3066\u8AAD\u307F\u53D6\u308C\u307E\u305B\u3093\u3067\u3057\u305F\u3002",
    actual: lastError instanceof Error ? lastError.message : void 0,
    aiHint: "The text is not valid JSON. Output strict JSON only: double quotes, no trailing commas, no comments."
  };
  throw new LessonSpecError([error]);
}
function canonicalJson(value) {
  if (value === null || typeof value !== "object")
    return JSON.stringify(value) ?? "null";
  if (Array.isArray(value))
    return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  const entries = Object.entries(value).filter(([, v]) => v !== void 0).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}
function fnv1a64(text) {
  let hash2 = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i2 = 0; i2 < text.length; i2++) {
    const code = text.charCodeAt(i2);
    hash2 ^= BigInt(code & 255);
    hash2 = hash2 * prime & mask;
    hash2 ^= BigInt(code >> 8 & 255);
    hash2 = hash2 * prime & mask;
  }
  return hash2.toString(16).padStart(16, "0");
}
function specSeed(spec) {
  return fnv1a64(canonicalJson(spec));
}
function deterministicUuid(seedText) {
  const hex = fnv1a64(`${seedText}#a`) + fnv1a64(`${seedText}#b`);
  const chars = hex.split("");
  chars[12] = "4";
  chars[16] = "8";
  const s = chars.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

// src/lessonEngine/validate.ts
var FIELD_KINDS = [
  "text",
  "checkbox",
  "single",
  "multiple",
  "radar",
  "drawing",
  "free",
  "order"
];
var MAX_SLIDES = 100;
var MAX_IMAGE_BYTES = 6e6;
var isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
function validateSpec(raw, options = {}) {
  const errors = [];
  const warnings = [];
  if (!isRecord(raw)) {
    errors.push({
      code: "NOT_LESSONSPEC",
      path: "",
      message: "LessonSpec\u306E\u5F62\u306B\u306A\u3063\u3066\u3044\u307E\u305B\u3093\u3002\u5148\u982D\u306B format \u3068 specVersion \u306E\u76EE\u5370\u304C\u5FC5\u8981\u3067\u3059\u3002",
      expected: `{"format": "${LESSONSPEC_FORMAT}", "specVersion": ${LESSONSPEC_VERSION}, ...}`,
      aiHint: `The top level must be a LessonSpec object starting with "format": "${LESSONSPEC_FORMAT}" and "specVersion": ${LESSONSPEC_VERSION}.`
    });
    return { errors, warnings };
  }
  const spec = raw;
  if (spec.format !== LESSONSPEC_FORMAT || spec.specVersion !== LESSONSPEC_VERSION) {
    errors.push({
      code: "NOT_LESSONSPEC",
      path: "format",
      message: "LessonSpec\u306E\u76EE\u5370\uFF08format\uFF0FspecVersion\uFF09\u304C\u7121\u3044\u304B\u3001\u5BFE\u5FDC\u3057\u3066\u3044\u306A\u3044\u7248\u3067\u3059\u3002",
      expected: `format: "${LESSONSPEC_FORMAT}", specVersion: ${LESSONSPEC_VERSION}`,
      actual: `format: ${JSON.stringify(spec.format)}, specVersion: ${JSON.stringify(spec.specVersion)}`,
      aiHint: `Set "format": "${LESSONSPEC_FORMAT}" and "specVersion": ${LESSONSPEC_VERSION} at the top level. Do not invent other marker values.`
    });
    return { errors, warnings };
  }
  if (typeof spec.title !== "string" || !spec.title.trim())
    errors.push({
      code: "TITLE_MISSING",
      path: "title",
      message: "\u6559\u6750\u306E\u30BF\u30A4\u30C8\u30EB\uFF08title\uFF09\u304C\u3042\u308A\u307E\u305B\u3093\u3002",
      aiHint: 'Add a non-empty string "title" at the top level.'
    });
  const worksheet = spec.worksheet;
  if (!isRecord(worksheet) || !Array.isArray(worksheet.fields) || worksheet.fields.length === 0) {
    errors.push({
      code: "MISSING_WORKSHEET",
      path: "worksheet",
      message: "\u30EF\u30FC\u30AF\u30B7\u30FC\u30C8\u306E\u5B9A\u7FA9\uFF08worksheet.fields\uFF09\u304C\u3042\u308A\u307E\u305B\u3093\u3002",
      aiHint: 'Add "worksheet": {"title": string, "fields": [{"id": string, "label": string, "kind": ...}]} with at least one field.'
    });
  }
  const fieldIds = /* @__PURE__ */ new Set();
  if (isRecord(worksheet) && Array.isArray(worksheet.fields)) {
    worksheet.fields.forEach((field, i2) => {
      const path = `worksheet.fields[${i2}]`;
      if (!isRecord(field) || typeof field.id !== "string" || !field.id) {
        errors.push({
          code: "MISSING_WORKSHEET",
          path,
          message: `\u30EF\u30FC\u30AF\u30B7\u30FC\u30C8\u306E\u9805\u76EE${i2 + 1}\u306B id \u304C\u3042\u308A\u307E\u305B\u3093\u3002`,
          aiHint: `Field at ${path} needs a unique string "id".`
        });
        return;
      }
      if (fieldIds.has(field.id))
        errors.push({
          code: "DUPLICATE_FIELD_ID",
          path,
          message: `\u30EF\u30FC\u30AF\u30B7\u30FC\u30C8\u306E\u9805\u76EE id\u300C${field.id}\u300D\u304C\u91CD\u8907\u3057\u3066\u3044\u307E\u3059\u3002`,
          actual: field.id,
          aiHint: `Field id "${field.id}" is used more than once. Give every field a unique id.`
        });
      fieldIds.add(field.id);
      if (field.kind !== void 0 && !FIELD_KINDS.includes(field.kind))
        errors.push({
          code: "UNKNOWN_FIELD_KIND",
          path: `${path}.kind`,
          message: `\u9805\u76EE\u300C${field.id}\u300D\u306E\u7A2E\u985E\u300C${String(field.kind)}\u300D\u306F\u4F7F\u3048\u307E\u305B\u3093\u3002`,
          expected: FIELD_KINDS.join(" / "),
          actual: String(field.kind),
          aiHint: `Field "${field.id}" has kind ${JSON.stringify(field.kind)}. Allowed kinds: ${FIELD_KINDS.join(", ")}.`
        });
      if (typeof field.label !== "string" || !field.label)
        errors.push({
          code: "MISSING_WORKSHEET",
          path: `${path}.label`,
          message: `\u9805\u76EE\u300C${field.id}\u300D\u306B\u30E9\u30D9\u30EB\uFF08label\uFF09\u304C\u3042\u308A\u307E\u305B\u3093\u3002`,
          aiHint: `Field "${field.id}" needs a non-empty "label".`
        });
    });
    const withSection = worksheet.fields.filter(
      (f) => isRecord(f) && typeof f.section === "string" && f.section
    );
    if (withSection.length > 0 && withSection.length < worksheet.fields.length) {
      const missing = worksheet.fields.filter((f) => !(isRecord(f) && typeof f.section === "string" && f.section)).map((f) => isRecord(f) ? String(f.id) : "?");
      errors.push({
        code: "SECTION_INCOMPLETE",
        path: "worksheet.fields",
        message: `\u30BB\u30AF\u30B7\u30E7\u30F3\u3092\u4F7F\u3046\u5834\u5408\u3001\u5168\u9805\u76EE\u306B\u30BB\u30AF\u30B7\u30E7\u30F3\u304C\u5FC5\u8981\u3067\u3059\u3002\u672A\u6307\u5B9A: ${missing.join(", ")}`,
        actual: missing.join(", "),
        aiHint: `Some fields have a "section" and others do not. Either give every field a section or remove sections entirely. Missing: ${missing.join(", ")}.`
      });
    }
  }
  if (!Array.isArray(spec.slides) || spec.slides.length === 0) {
    errors.push({
      code: "SLIDES_MISSING",
      path: "slides",
      message: "\u30B9\u30E9\u30A4\u30C9\uFF08slides\uFF09\u304C\u3042\u308A\u307E\u305B\u3093\u3002",
      aiHint: 'Add a non-empty "slides" array.'
    });
    return { errors, warnings };
  }
  if (spec.slides.length > MAX_SLIDES)
    errors.push({
      code: "TOO_MANY_SLIDES",
      path: "slides",
      message: `\u30B9\u30E9\u30A4\u30C9\u306F${MAX_SLIDES}\u679A\u307E\u3067\u3067\u3059\uFF08${spec.slides.length}\u679A\u3042\u308A\u307E\u3059\uFF09\u3002`,
      actual: String(spec.slides.length),
      aiHint: `The spec has ${spec.slides.length} slides; the limit is ${MAX_SLIDES}.`
    });
  spec.slides.forEach((slide, si) => {
    const slidePath = `slides[${si}]`;
    const slideName = isRecord(slide) && typeof slide.title === "string" ? `\u30B9\u30E9\u30A4\u30C9${si + 1}\u300C${slide.title}\u300D` : `\u30B9\u30E9\u30A4\u30C9${si + 1}`;
    if (!isRecord(slide) || !Array.isArray(slide.blocks)) {
      errors.push({
        code: "UNKNOWN_BLOCK_TYPE",
        path: slidePath,
        slide: slideName,
        message: `${slideName}\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\uFF08blocks \u304C\u5FC5\u8981\u3067\u3059\uFF09\u3002`,
        aiHint: `Slide ${si} must be an object with a "blocks" array.`
      });
      return;
    }
    slide.blocks.forEach((block, bi) => {
      const path = `${slidePath}.blocks[${bi}]`;
      const where = `${slideName}\u306E${bi + 1}\u756A\u76EE`;
      if (!isRecord(block) || typeof block.type !== "string") {
        errors.push({
          code: "UNKNOWN_BLOCK_TYPE",
          path,
          slide: slideName,
          message: `${where}\u306E\u30D6\u30ED\u30C3\u30AF\u306B type \u304C\u3042\u308A\u307E\u305B\u3093\u3002`,
          expected: BLOCK_TYPES.join(" / "),
          aiHint: `Block at ${path} needs a "type". Allowed types: ${BLOCK_TYPES.join(", ")}.`
        });
        return;
      }
      if (!BLOCK_TYPES.includes(block.type)) {
        errors.push({
          code: "UNKNOWN_BLOCK_TYPE",
          path,
          slide: slideName,
          message: `${where}\u306E\u30D6\u30ED\u30C3\u30AF\u7A2E\u5225\u300C${block.type}\u300D\u306F\u4F7F\u3048\u307E\u305B\u3093\u3002`,
          expected: BLOCK_TYPES.join(" / "),
          actual: block.type,
          aiHint: `Block type ${JSON.stringify(block.type)} at ${path} is not allowed. Allowed types: ${BLOCK_TYPES.join(", ")}. Do not substitute a similar type silently; restructure the content with allowed types.`
        });
        return;
      }
      if (block.type === "question") {
        if (typeof block.field !== "string" || !fieldIds.has(block.field))
          errors.push({
            code: "UNKNOWN_FIELD_REF",
            path: `${path}.field`,
            slide: slideName,
            message: `${where}\u304C\u3001\u5B58\u5728\u3057\u306A\u3044\u9805\u76EE\u300C${String(block.field)}\u300D\u3092\u53C2\u7167\u3057\u3066\u3044\u307E\u3059\u3002`,
            actual: String(block.field),
            expected: [...fieldIds].join(" / "),
            aiHint: `Question block at ${path} references field ${JSON.stringify(block.field)}, which is not defined in worksheet.fields. Defined ids: ${[...fieldIds].join(", ")}.`
          });
      }
      if (block.type === "checks" && Array.isArray(block.fields)) {
        for (const id of block.fields)
          if (typeof id !== "string" || !fieldIds.has(id))
            errors.push({
              code: "UNKNOWN_FIELD_REF",
              path: `${path}.fields`,
              slide: slideName,
              message: `${where}\u304C\u3001\u5B58\u5728\u3057\u306A\u3044\u9805\u76EE\u300C${String(id)}\u300D\u3092\u53C2\u7167\u3057\u3066\u3044\u307E\u3059\u3002`,
              actual: String(id),
              expected: [...fieldIds].join(" / "),
              aiHint: `Checks block at ${path} references field ${JSON.stringify(id)}, which is not defined. Defined ids: ${[...fieldIds].join(", ")}.`
            });
      }
      if (block.type === "chart") {
        const points = block.points;
        if (!Array.isArray(points) || points.length === 0 || points.some(
          (p) => !isRecord(p) || typeof p.label !== "string" || typeof p.value !== "number" || !Number.isFinite(p.value)
        ))
          errors.push({
            code: "CHART_DATA_INVALID",
            path: `${path}.points`,
            slide: slideName,
            message: `${where}\u306E\u30B0\u30E9\u30D5\u306E\u30C7\u30FC\u30BF\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\uFF08label \u3068\u6570\u5024\u306E value \u304C\u5FC5\u8981\u3067\u3059\uFF09\u3002`,
            aiHint: `Chart at ${path} needs points: [{label: string, value: finite number}] with at least one point.`
          });
      }
      if (block.type === "image") {
        const name = typeof block.src === "string" ? block.src : typeof block.path === "string" ? block.path : void 0;
        if (name !== void 0 && options.assets && !options.assets.has(name) && !options.assets.has(name.split("/").pop() ?? name)) {
          if (options.missingImageIsError)
            errors.push({
              code: "IMAGE_MISSING",
              path: `${path}.src`,
              slide: slideName,
              message: `${where}\u306E\u753B\u50CF\u300C${name}\u300D\u304C\u30D1\u30C3\u30B1\u30FC\u30B8\u306B\u5165\u3063\u3066\u3044\u307E\u305B\u3093\u3002`,
              actual: name,
              aiHint: `Image "${name}" is referenced but not included in the package assets. Include the file or remove the src to make it a frame.`
            });
          else
            warnings.push(
              `${where}\u306E\u753B\u50CF\u300C${name}\u300D\u304C\u4ED8\u5C5E\u3057\u3066\u3044\u306A\u3044\u305F\u3081\u3001\u753B\u50CF\u306E\u67A0\u3068\u3057\u3066\u53D6\u308A\u8FBC\u307F\u307E\u3059\u3002`
            );
        }
      }
    });
  });
  return { errors, warnings };
}

// src/featureVersions.ts
var featureVersionSchema = `
CREATE TABLE IF NOT EXISTS feature_versions(deck TEXT NOT NULL, feature TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(deck,feature));`;
function versionTriggers(table, feature, deckOf) {
  const bump = (alias) => `INSERT INTO feature_versions(deck,feature,version) VALUES(${deckOf(alias)},'${feature}',1) ON CONFLICT(deck,feature) DO UPDATE SET version=version+1;`;
  return `
CREATE TRIGGER IF NOT EXISTS fv_${table}_ins AFTER INSERT ON ${table} BEGIN ${bump("NEW")} END;
CREATE TRIGGER IF NOT EXISTS fv_${table}_upd AFTER UPDATE ON ${table} BEGIN ${bump("NEW")} END;
CREATE TRIGGER IF NOT EXISTS fv_${table}_del AFTER DELETE ON ${table} BEGIN ${bump("OLD")} END;`;
}

// src/surveys.ts
var SurveyError = class extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};

// src/worksheets.ts
var TEXT_PLACEHOLDER_DEFAULT = "\u3053\u3053\u306B\u81EA\u5206\u306E\u8003\u3048\u3092\u5165\u529B";
function check(ok, message, status = 400) {
  if (!ok) throw new SurveyError(status, message);
}
var str = (v, max) => typeof v === "string" && v.length <= max;
function parseWorksheet(value) {
  const v = value;
  check(
    v && str(v.title, 200) && v.title.trim() && str(v.description, 1e3),
    "\u30BF\u30A4\u30C8\u30EB\u30FB\u8AAC\u660E\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
  );
  const validSize = (value2, min, max) => value2 === void 0 || typeof value2 === "number" && Number.isInteger(value2) && value2 >= min && value2 <= max;
  check(
    validSize(v.fontSize, 12, 60),
    "\u6587\u5B57\u306E\u5927\u304D\u3055\u306F12\u301C60\u3067\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
  );
  check(
    Array.isArray(v.fields) && v.fields.length > 0 && v.fields.length <= 40,
    "\u5165\u529B\u6B04\u306F1\u301C40\u9805\u76EE\u3067\u3059\u3002"
  );
  const ids = /* @__PURE__ */ new Set();
  let sections;
  if (v.sections !== void 0) {
    check(
      Array.isArray(v.sections) && v.sections.length <= 40,
      "\u30BB\u30AF\u30B7\u30E7\u30F3\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    const sectionIds = /* @__PURE__ */ new Set();
    sections = v.sections.map((s) => {
      check(
        s && typeof s.id === "string" && /^[a-zA-Z0-9_-]{1,60}$/.test(s.id) && !sectionIds.has(s.id) && str(s.title, 200),
        "\u30BB\u30AF\u30B7\u30E7\u30F3\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
      );
      sectionIds.add(s.id);
      return { id: s.id, title: s.title };
    });
  }
  const fields = v.fields.map((f) => {
    check(
      f && typeof f.id === "string" && /^[a-zA-Z0-9_-]{1,60}$/.test(f.id) && !["__proto__", "constructor", "prototype"].includes(f.id) && !ids.has(f.id),
      "\u5165\u529B\u6B04\u306EID\u304C\u4E0D\u6B63\u3067\u3059\u3002"
    );
    check(
      validSize(f.widthPercent, 20, 100) && validSize(f.inputHeight, 32, 400) && validSize(f.fontSize, 12, 60),
      "\u5165\u529B\u6B04\u306E\u5E45\u30FB\u9AD8\u3055\u30FB\u6587\u5B57\u306E\u5927\u304D\u3055\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    ids.add(f.id);
    check(
      f.sectionId === void 0 || typeof f.sectionId === "string" && /^[a-zA-Z0-9_-]{1,60}$/.test(f.sectionId) && (!sections || sections.some(
        (s) => s.id === f.sectionId && s.title === f.section
      )),
      "\u30BB\u30AF\u30B7\u30E7\u30F3\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    check(!sections || !!f.sectionId, "\u5165\u529B\u6B04\u306E\u30BB\u30AF\u30B7\u30E7\u30F3\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002");
    check(
      str(f.label, 200) && f.label.trim() && str(f.placeholder, 200) && str(f.section, 200) && typeof f.wide === "boolean" && [
        "text",
        "checkbox",
        "single",
        "multiple",
        "radar",
        "drawing",
        "free",
        "order"
      ].includes(f.kind),
      "\u5165\u529B\u6B04\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    check(
      Array.isArray(f.options) && (f.kind === "single" || f.kind === "multiple" || f.kind === "order" ? f.options.length >= 2 && f.options.length <= 10 : f.options.length === 0) && f.options.every((o) => str(o, 100) && o.trim()) && new Set(f.options).size === f.options.length,
      "\u9078\u629E\u80A2\u306F\u91CD\u8907\u3057\u306A\u30442\u301C10\u9805\u76EE\u3067\u3059\u3002"
    );
    check(
      f.reason === void 0 || typeof f.reason === "boolean" && (f.kind === "single" || f.kind === "multiple"),
      "\u7406\u7531\u6B04\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    check(
      f.aggregatePublic === void 0 || typeof f.aggregatePublic === "boolean" && (f.kind === "single" || f.kind === "multiple"),
      "\u96C6\u8A08\u306E\u516C\u958B\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    check(
      f.optionsVertical === void 0 || typeof f.optionsVertical === "boolean" && (f.kind === "single" || f.kind === "multiple"),
      "\u9078\u629E\u80A2\u306E\u4E26\u3073\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    check(
      f.hideLabel === void 0 || typeof f.hideLabel === "boolean" && f.kind !== "checkbox",
      "\u9805\u76EE\u540D\u306E\u8868\u793A\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    check(
      (f.labelLayout === void 0 || f.labelLayout === "left" && f.kind !== "checkbox") && (f.labelVertical === void 0 || typeof f.labelVertical === "boolean" && f.kind !== "checkbox") && (f.labelCompact === void 0 || typeof f.labelCompact === "boolean" && f.kind !== "checkbox"),
      "\u898B\u51FA\u3057\u306E\u8868\u793A\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    check(
      f.orderAsListed === void 0 || typeof f.orderAsListed === "boolean" && f.kind === "order",
      "\u4E26\u3073\u66FF\u3048\u524D\u306E\u8868\u793A\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    if (f.kind === "radar") {
      const radar = f.radar;
      const validLabels = (labels, min, max) => Array.isArray(labels) && labels.length >= min && labels.length <= max && labels.every((label) => str(label, 80) && label.trim()) && new Set(labels.map((label) => label.trim())).size === labels.length;
      check(
        radar && validLabels(radar.axes, 3, 10) && validLabels(radar.series, 1, 4) && Number.isInteger(radar.min) && Number.isInteger(radar.max) && radar.min >= 0 && radar.max <= 100 && radar.min < radar.max,
        "\u30EC\u30FC\u30C0\u30FC\u30C1\u30E3\u30FC\u30C8\u306E\u9805\u76EE\u30FB\u7CFB\u5217\u30FB\u6570\u5024\u306E\u7BC4\u56F2\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
      );
    } else
      check(
        f.radar === void 0,
        "\u30EC\u30FC\u30C0\u30FC\u30C1\u30E3\u30FC\u30C8\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
      );
    return {
      id: f.id,
      label: f.label.trim(),
      kind: f.kind,
      options: [...f.options],
      placeholder: (f.kind === "drawing" || f.kind === "free") && f.placeholder === TEXT_PLACEHOLDER_DEFAULT ? "" : f.placeholder,
      section: f.section,
      ...f.sectionId !== void 0 ? { sectionId: f.sectionId } : {},
      wide: f.wide,
      ...f.reason ? { reason: true } : {},
      ...f.aggregatePublic ? { aggregatePublic: true } : {},
      ...f.hideLabel ? { hideLabel: true } : {},
      ...f.labelLayout ? { labelLayout: f.labelLayout } : {},
      ...f.labelVertical ? { labelVertical: true } : {},
      ...f.labelCompact ? { labelCompact: true } : {},
      ...f.optionsVertical ? { optionsVertical: true } : {},
      ...f.orderAsListed ? { orderAsListed: true } : {},
      ...f.widthPercent !== void 0 ? { widthPercent: f.widthPercent } : {},
      ...f.inputHeight !== void 0 ? { inputHeight: f.inputHeight } : {},
      ...f.fontSize !== void 0 ? { fontSize: f.fontSize } : {},
      ...f.radar ? {
        radar: {
          axes: f.radar.axes.map((v2) => v2.trim()),
          series: f.radar.series.map((v2) => v2.trim()),
          min: f.radar.min,
          max: f.radar.max
        }
      } : {}
    };
  });
  let modalLayout;
  if (v.modalLayout !== void 0) {
    const layout = v.modalLayout;
    check(
      layout && Array.isArray(layout.items) && layout.items.length <= fields.length,
      "\u30EC\u30A4\u30A2\u30A6\u30C8\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    const placed = /* @__PURE__ */ new Set();
    modalLayout = {
      items: layout.items.map((item) => {
        check(
          item && typeof item.id === "string" && ids.has(item.id) && !placed.has(item.id) && validSize(item.x, 0, 950) && validSize(item.y, 0, 1e4) && validSize(item.w, 50, 1e3) && validSize(item.h, 60, 3e3) && item.x + item.w <= 1e3 && item.y + item.h <= 11e3,
          "\u30EC\u30A4\u30A2\u30A6\u30C8\u306E\u4F4D\u7F6E\u30FB\u5927\u304D\u3055\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
        );
        placed.add(item.id);
        return { id: item.id, x: item.x, y: item.y, w: item.w, h: item.h };
      })
    };
  }
  return {
    title: v.title.trim(),
    description: v.description,
    fields,
    ...sections ? { sections } : {},
    ...v.fontSize !== void 0 ? { fontSize: v.fontSize } : {},
    ...modalLayout ? { modalLayout } : {}
  };
}
function parseWorksheetBinding(value) {
  const v = value;
  check(
    v && /^[a-f0-9-]{36}$/.test(v.deckId) && /^[a-f0-9-]{36}$/.test(v.worksheetId),
    "\u30EF\u30FC\u30AF\u30B7\u30FC\u30C8\u306E\u53C2\u7167\u304C\u4E0D\u6B63\u3067\u3059\u3002"
  );
  return { ...parseWorksheet(v), deckId: v.deckId, worksheetId: v.worksheetId };
}
var worksheetSchema = `CREATE TABLE IF NOT EXISTS worksheets(id TEXT PRIMARY KEY,deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,definition TEXT NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS worksheets_deck ON worksheets(deck); CREATE TABLE IF NOT EXISTS worksheet_answers(worksheet TEXT NOT NULL REFERENCES worksheets(id) ON DELETE CASCADE,author TEXT NOT NULL,value TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(worksheet,author));` + featureVersionSchema + versionTriggers("worksheets", "worksheets", (a) => `${a}.deck`) + versionTriggers(
  "worksheet_answers",
  "worksheets",
  // On a cascading delete the parent sheet is already gone, so the
  // lookup yields NULL; bump a throwaway counter instead of failing.
  (a) => `COALESCE((SELECT deck FROM worksheets WHERE id=${a}.worksheet),'')`
);

// src/surveyBinding.ts
function parseSurveyBinding(value) {
  const v = value;
  if (!v || typeof v.deckId !== "string" || typeof v.surveyId !== "string" || !/^[a-f0-9-]{36}$/.test(v.deckId) || !/^[a-f0-9-]{36}$/.test(v.surveyId) || typeof v.question !== "string" || !v.question.trim() || v.question.length > 200 || !["single", "multiple", "text"].includes(v.kind) || !Array.isArray(v.options) || v.options.length > 10 || (v.kind === "text" ? v.options.length !== 0 : v.options.length < 2) || v.options.some((o) => typeof o !== "string" || !o.trim() || o.length > 60)) {
    throw new Error("\u30B9\u30E9\u30A4\u30C9\u5185\u30A2\u30F3\u30B1\u30FC\u30C8\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  }
  return {
    deckId: v.deckId,
    surveyId: v.surveyId,
    question: v.question,
    kind: v.kind,
    options: [...v.options]
  };
}

// src/responseFields.ts
function parseResponseField(value) {
  const v = value;
  if (!v || typeof v.showLabel !== "boolean" || v.showSection !== void 0 && typeof v.showSection !== "boolean")
    throw Error("\u5165\u529B\u6B04\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  if (v.source === "survey")
    return {
      source: "survey",
      ...parseSurveyBinding(v),
      showLabel: v.showLabel,
      ...v.showSection === void 0 ? {} : { showSection: v.showSection }
    };
  if (v.source !== "worksheet" || typeof v.deckId !== "string" || typeof v.worksheetId !== "string" || !/^[a-f0-9-]{36}$/.test(v.deckId) || !/^[a-f0-9-]{36}$/.test(v.worksheetId))
    throw Error("\u5165\u529B\u6B04\u306E\u53C2\u7167\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  const field = parseWorksheet({
    title: "\u5165\u529B\u6B04",
    description: "",
    fields: [v.field]
  }).fields[0];
  return {
    source: "worksheet",
    deckId: v.deckId,
    worksheetId: v.worksheetId,
    field,
    showLabel: v.showLabel,
    ...v.showSection === void 0 ? {} : { showSection: v.showSection }
  };
}

// src/chartData.ts
var chartColors = [
  "#587d59",
  "#6c97bd",
  "#d4a35d",
  "#b98099",
  "#8b7cb0",
  "#70a997"
];
function parseChart(value) {
  const c = value, fail = () => {
    throw new Error(
      "\u30B0\u30E9\u30D5\u306F0\u301C12\u9805\u76EE\u3001\u5024\u306F-100\u4E07\u301C100\u4E07\uFF08\u5186\u30B0\u30E9\u30D5\u306F0\u4EE5\u4E0A\uFF09\u3067\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
  };
  if (!c || !["bar", "line", "pie"].includes(c.kind) || typeof c.title !== "string" || c.title.length > 100 || typeof c.showValues !== "boolean" || typeof c.showLegend !== "boolean" || !Array.isArray(c.series) || c.series.length > 12)
    return fail();
  const ids = /* @__PURE__ */ new Set();
  const series = c.series.map((p) => {
    if (!p || typeof p.id !== "string" || !p.id.length || p.id.length > 100 || ids.has(p.id) || typeof p.label !== "string" || p.label.length > 60 || typeof p.value !== "number" || !Number.isFinite(p.value) || Math.abs(p.value) > 1e6 || c.kind === "pie" && p.value < 0 || !/^#[\da-f]{6}$/i.test(p.color))
      return fail();
    ids.add(p.id);
    return { id: p.id, label: p.label, value: p.value, color: p.color };
  });
  return {
    kind: c.kind,
    title: c.title,
    series,
    showValues: c.showValues,
    showLegend: c.showLegend
  };
}

// src/surveyResults.ts
function parseSurveyResultBinding(value) {
  const v = value;
  if (!v || typeof v.deckId !== "string" || typeof v.surveyId !== "string" || !/^[a-f0-9-]{36}$/.test(v.deckId) || !/^[a-f0-9-]{36}$/.test(v.surveyId) || !["chart", "caption"].includes(v.part))
    throw Error("\u30A2\u30F3\u30B1\u30FC\u30C8\u96C6\u8A08\u306E\u53C2\u7167\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  return { deckId: v.deckId, surveyId: v.surveyId, part: v.part };
}

// src/webbingBinding.ts
function parseWebbingBinding(value) {
  const v = value;
  if (!v || typeof v.deckId !== "string" || typeof v.mapId !== "string" || !/^[a-f0-9-]{36}$/.test(v.deckId) || !/^[a-f0-9-]{36}$/.test(v.mapId) || typeof v.title !== "string" || !v.title.trim() || v.title.length > 100) {
    throw new Error("\u30B9\u30E9\u30A4\u30C9\u5185\u30A6\u30A7\u30D3\u30F3\u30B0\u30DE\u30C3\u30D7\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  }
  return { deckId: v.deckId, mapId: v.mapId, title: v.title };
}

// src/groups.ts
var groupSchema = `
CREATE TABLE IF NOT EXISTS deck_groups(id TEXT PRIMARY KEY, deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, name TEXT NOT NULL, sort INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS deck_groups_deck ON deck_groups(deck);
CREATE TABLE IF NOT EXISTS deck_group_members(deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, user TEXT NOT NULL, grp TEXT NOT NULL, PRIMARY KEY(deck,user));` + featureVersionSchema + versionTriggers("deck_groups", "groups", (a) => `${a}.deck`) + versionTriggers("deck_group_members", "groups", (a) => `${a}.deck`);

// src/thinkingTools.ts
var ThinkingError = class extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
var insist = (ok, status, message) => {
  if (!ok) throw new ThinkingError(status, message);
};
var MAX_SCENES = 10;
var MAX_LABEL = 40;
var CARD_COLORS = ["yellow", "blue", "pink", "green"];
var thinkingSchema = `
CREATE TABLE IF NOT EXISTS thinking_tools(id TEXT PRIMARY KEY, deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, kind TEXT NOT NULL, template TEXT NOT NULL, unit TEXT NOT NULL, definition TEXT NOT NULL, series TEXT, status TEXT NOT NULL, scene TEXT, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS thinking_tools_deck ON thinking_tools(deck);
CREATE TABLE IF NOT EXISTS thinking_points(tool TEXT NOT NULL REFERENCES thinking_tools(id) ON DELETE CASCADE, owner TEXT NOT NULL, scene TEXT NOT NULL, value TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', author TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(tool, owner, scene));
CREATE INDEX IF NOT EXISTS thinking_points_tool ON thinking_points(tool);
CREATE TABLE IF NOT EXISTS thinking_locks(tool TEXT NOT NULL REFERENCES thinking_tools(id) ON DELETE CASCADE, owner TEXT NOT NULL, scene TEXT NOT NULL, user TEXT NOT NULL, name TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(tool, owner, scene));
CREATE TABLE IF NOT EXISTS thinking_cards(id TEXT PRIMARY KEY, tool TEXT NOT NULL REFERENCES thinking_tools(id) ON DELETE CASCADE, deck TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL, zone TEXT NOT NULL, parent TEXT, sort INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL, color TEXT NOT NULL DEFAULT '', x REAL NOT NULL DEFAULT 0.5, y REAL NOT NULL DEFAULT 0.5, author TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS thinking_cards_tool ON thinking_cards(tool, owner);
CREATE INDEX IF NOT EXISTS thinking_cards_deck ON thinking_cards(deck);
CREATE TABLE IF NOT EXISTS thinking_nodes(id TEXT PRIMARY KEY, tool TEXT NOT NULL REFERENCES thinking_tools(id) ON DELETE CASCADE, deck TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL, parent TEXT, text TEXT NOT NULL, x REAL NOT NULL DEFAULT 0.5, y REAL NOT NULL DEFAULT 0.5, author TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS thinking_nodes_tool ON thinking_nodes(tool, owner);
CREATE INDEX IF NOT EXISTS thinking_nodes_deck ON thinking_nodes(deck);` + featureVersionSchema + versionTriggers("thinking_tools", "thinking", (a) => `${a}.deck`) + versionTriggers(
  "thinking_points",
  "thinking",
  (a) => `COALESCE((SELECT deck FROM thinking_tools WHERE id=${a}.tool),'')`
) + versionTriggers(
  "thinking_cards",
  "thinking",
  (a) => `COALESCE((SELECT deck FROM thinking_tools WHERE id=${a}.tool),'')`
) + versionTriggers(
  "thinking_nodes",
  "thinking",
  (a) => `COALESCE((SELECT deck FROM thinking_tools WHERE id=${a}.tool),'')`
) + versionTriggers(
  "thinking_locks",
  "thinking",
  (a) => `COALESCE((SELECT deck FROM thinking_tools WHERE id=${a}.tool),'')`
);
var cols = (labels) => labels.map((label, i2) => ({
  id: String.fromCharCode(97 + i2),
  label,
  rect: [i2 / labels.length, 0, 1 / labels.length, 1],
  anchor: [(i2 + 0.5) / labels.length, 0.5]
}));
var quad = (labels) => labels.map((label, i2) => ({
  id: String.fromCharCode(97 + i2),
  label,
  rect: [i2 % 2 === 1 ? 0.5 : 0, i2 >= 2 ? 0.5 : 0, 0.5, 0.5],
  anchor: [i2 % 2 === 1 ? 0.75 : 0.25, i2 >= 2 ? 0.75 : 0.25]
}));
var BOARD_ZONE_SPECS = {
  venn2: [
    { id: "a", label: "A", anchor: [0.2, 0.5] },
    { id: "b", label: "B", anchor: [0.8, 0.5] },
    { id: "ab", label: "A\u3068B\u306E\u91CD\u306A\u308A", anchor: [0.5, 0.5] }
  ],
  venn3: [
    { id: "a", label: "A", anchor: [0.5, 0.18] },
    { id: "b", label: "B", anchor: [0.18, 0.8] },
    { id: "c", label: "C", anchor: [0.82, 0.8] },
    { id: "ab", label: "A\u3068B", anchor: [0.38, 0.42] },
    { id: "ac", label: "A\u3068C", anchor: [0.62, 0.42] },
    { id: "bc", label: "B\u3068C", anchor: [0.5, 0.76] },
    { id: "abc", label: "A\u3068B\u3068C", anchor: [0.5, 0.56] }
  ],
  ychart: [
    { id: "a", label: "\u898B\u305F\u3053\u3068", rect: [0, 0, 0.5, 0.55], anchor: [0.25, 0.27] },
    { id: "b", label: "\u805E\u3044\u305F\u3053\u3068", rect: [0.5, 0, 0.5, 0.55], anchor: [0.75, 0.27] },
    { id: "c", label: "\u611F\u3058\u305F\u3053\u3068", rect: [0.25, 0.55, 0.5, 0.45], anchor: [0.5, 0.77] }
  ],
  xchart: [
    { id: "a", label: "\u898B\u305F\u76EE", wedge: "top", rect: [0.33, 0.03, 0.34, 0.28], anchor: [0.5, 0.15] },
    { id: "b", label: "\u97F3", wedge: "right", rect: [0.69, 0.33, 0.28, 0.34], anchor: [0.85, 0.5] },
    { id: "c", label: "\u611F\u3058", wedge: "bottom", rect: [0.33, 0.69, 0.34, 0.28], anchor: [0.5, 0.85] },
    { id: "d", label: "\u306B\u304A\u3044", wedge: "left", rect: [0.03, 0.33, 0.28, 0.34], anchor: [0.15, 0.5] }
  ],
  wchart: cols(["\u3044\u3064", "\u3069\u3053\u3067", "\u3060\u308C\u304C", "\u4F55\u3092", "\u306A\u305C\u30FB\u3069\u306E\u3088\u3046\u306B"]),
  tchart: cols(["\u30E1\u30EA\u30C3\u30C8", "\u30C7\u30E1\u30EA\u30C3\u30C8"]),
  pmi: cols(["\u3088\u3044\u70B9\uFF08Plus\uFF09", "\u8AB2\u984C\uFF08Minus\uFF09", "\u9762\u767D\u3044\u70B9\uFF08Interesting\uFF09"]),
  matrix: quad(["\u5DE6\u4E0A", "\u53F3\u4E0A", "\u5DE6\u4E0B", "\u53F3\u4E0B"]),
  kwl: cols([
    "\u77E5\u3063\u3066\u3044\u308B\u3053\u3068\uFF08K\uFF09",
    "\u77E5\u308A\u305F\u3044\u3053\u3068\uFF08W\uFF09",
    "\u5206\u304B\u3063\u305F\u3053\u3068\uFF08L\uFF09"
  ]),
  // Step chart (stage 4): one sequence of cards. The single zone is
  // a formality so every board path (record, results, text mining,
  // sharing) keeps working; the order lives in the cards' sort.
  steps: [{ id: "all", label: "\u624B\u9806", rect: [0, 0, 1, 1], anchor: [0.5, 0.5] }],
  // Stage 4, remaining templates. The card boxes stay upright and
  // axis-aligned even on the fishbone (design review 🟡); the
  // figure's lines live in ThinkingBoardArt. The title is drawn
  // inside the figure (head / body / dome / handle) except on the
  // pyramid, which has no room for it.
  fishbone: [
    { id: "a", label: "\u5DE6\u4E0A", rect: [0.02, 0.03, 0.36, 0.42], anchor: [0.2, 0.24] },
    { id: "b", label: "\u53F3\u4E0A", rect: [0.44, 0.03, 0.34, 0.42], anchor: [0.61, 0.24] },
    { id: "c", label: "\u5DE6\u4E0B", rect: [0.02, 0.55, 0.36, 0.42], anchor: [0.2, 0.76] },
    { id: "d", label: "\u53F3\u4E0B", rect: [0.44, 0.55, 0.34, 0.42], anchor: [0.61, 0.76] }
  ],
  butterfly2: [
    { id: "a", label: "\u5DE6", rect: [0.03, 0.1, 0.4, 0.8], anchor: [0.23, 0.5] },
    { id: "b", label: "\u53F3", rect: [0.57, 0.1, 0.4, 0.8], anchor: [0.77, 0.5] }
  ],
  butterfly4: [
    { id: "a", label: "\u5F37\u3044\u8CDB\u6210", rect: [0.03, 0.04, 0.4, 0.44], anchor: [0.23, 0.26] },
    { id: "b", label: "\u8CDB\u6210", rect: [0.03, 0.52, 0.4, 0.44], anchor: [0.23, 0.74] },
    { id: "c", label: "\u53CD\u5BFE", rect: [0.57, 0.52, 0.4, 0.44], anchor: [0.77, 0.74] },
    { id: "d", label: "\u5F37\u3044\u53CD\u5BFE", rect: [0.57, 0.04, 0.4, 0.44], anchor: [0.77, 0.26] }
  ],
  jellyfish: [0, 1, 2, 3].map((i2) => ({
    id: String.fromCharCode(97 + i2),
    label: `\u8DB3${i2 + 1}`,
    rect: [0.02 + i2 * 0.245, 0.4, 0.225, 0.57],
    anchor: [0.02 + i2 * 0.245 + 0.1125, 0.68]
  })),
  pyramid3: [
    { id: "a", label: "1\u6BB5\u76EE", rect: [0.32, 0.05, 0.36, 0.29], anchor: [0.5, 0.19] },
    { id: "b", label: "2\u6BB5\u76EE", rect: [0.18, 0.36, 0.64, 0.29], anchor: [0.5, 0.5] },
    { id: "c", label: "3\u6BB5\u76EE", rect: [0.04, 0.67, 0.92, 0.29], anchor: [0.5, 0.81] }
  ],
  pyramid4: [
    { id: "a", label: "1\u6BB5\u76EE", rect: [0.35, 0.04, 0.3, 0.22], anchor: [0.5, 0.15] },
    { id: "b", label: "2\u6BB5\u76EE", rect: [0.24, 0.28, 0.52, 0.22], anchor: [0.5, 0.39] },
    { id: "c", label: "3\u6BB5\u76EE", rect: [0.13, 0.52, 0.74, 0.22], anchor: [0.5, 0.63] },
    { id: "d", label: "4\u6BB5\u76EE", rect: [0.02, 0.76, 0.96, 0.22], anchor: [0.5, 0.87] }
  ],
  kumade: [0, 1, 2, 3, 4].map((i2) => ({
    id: String.fromCharCode(97 + i2),
    label: `\u6B6F${i2 + 1}`,
    rect: [i2 * 0.2, 0.24, 0.2, 0.73],
    anchor: [(i2 + 0.5) * 0.2, 0.6]
  }))
};
function cleanLabel(value, label, max = MAX_LABEL) {
  insist(
    typeof value === "string" && value.trim().length > 0 && value.length <= max,
    400,
    `${label}\u306F1\u301C${max}\u6587\u5B57\u3067\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002`
  );
  return value.trim().replace(/\s+/g, " ");
}
var TEMPLATES = [
  "axis2",
  "axis1",
  "emotion",
  "ratio",
  "curve",
  "venn2",
  "venn3",
  "ychart",
  "xchart",
  "wchart",
  "tchart",
  "pmi",
  "matrix",
  "kwl",
  "steps",
  "webbing",
  "fishbone",
  "butterfly2",
  "butterfly4",
  "jellyfish",
  "pyramid3",
  "pyramid4",
  "kumade"
];
function parseThinkingDefinition(template, raw) {
  insist(
    typeof template === "string" && TEMPLATES.includes(template),
    400,
    "\u601D\u8003\u30C4\u30FC\u30EB\u306E\u7A2E\u985E\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
  );
  const t = template;
  const value = raw;
  insist(
    value && typeof value === "object" && !Array.isArray(value),
    400,
    "\u601D\u8003\u30C4\u30FC\u30EB\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
  );
  const title = cleanLabel(value.title, "\u30C4\u30FC\u30EB\u306E\u540D\u524D", 60);
  if (t === "webbing") {
    return {
      template: t,
      definition: {
        title,
        xMin: "",
        xMax: "",
        yMin: "",
        yMax: "",
        scale: "none",
        vertical: false,
        nameA: "",
        nameB: "",
        zones: [],
        cardColors: [],
        scenes: [],
        sceneMode: "teacher",
        reason: false,
        lines: []
      }
    };
  }
  if (BOARD_ZONE_SPECS[t]) {
    const spec = BOARD_ZONE_SPECS[t];
    insist(
      value.zones === void 0 || Array.isArray(value.zones),
      400,
      "\u533A\u5207\u308A\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    const given = /* @__PURE__ */ new Map();
    for (const entry of value.zones ?? []) {
      const z = entry;
      insist(
        z && typeof z === "object" && typeof z.id === "string",
        400,
        "\u533A\u5207\u308A\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
      );
      given.set(z.id, z.label);
    }
    const zones = migrateXChartLabels(
      t,
      spec.map((zone) => ({
        id: zone.id,
        label: given.get(zone.id) === void 0 ? zone.label : cleanLabel(given.get(zone.id), "\u533A\u5207\u308A\u306E\u540D\u524D")
      }))
    );
    insist(
      [...given.keys()].every((id) => spec.some((zone) => zone.id === id)),
      400,
      "\u533A\u5207\u308A\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    const cardColors = [];
    insist(
      value.cardColors === void 0 || Array.isArray(value.cardColors),
      400,
      "\u30AB\u30FC\u30C9\u306E\u8272\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    for (const entry of value.cardColors ?? []) {
      const c = entry;
      insist(
        c && typeof c === "object" && typeof c.color === "string" && CARD_COLORS.includes(c.color) && !cardColors.some((x2) => x2.color === c.color),
        400,
        "\u30AB\u30FC\u30C9\u306E\u8272\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
      );
      cardColors.push({
        color: c.color,
        label: cleanLabel(c.label, "\u8272\u306E\u610F\u5473", 20)
      });
    }
    insist(cardColors.length <= 4, 400, "\u30AB\u30FC\u30C9\u306E\u8272\u306F4\u3064\u307E\u3067\u3067\u3059\u3002");
    return {
      template: t,
      definition: {
        title,
        xMin: "",
        xMax: "",
        yMin: "",
        yMax: "",
        scale: "none",
        vertical: false,
        nameA: "",
        nameB: "",
        zones,
        cardColors,
        scenes: [],
        sceneMode: "teacher",
        reason: false,
        lines: []
      }
    };
  }
  insist(
    value.scenes === void 0 || Array.isArray(value.scenes),
    400,
    "\u5834\u9762\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
  );
  const scenesRaw = Array.isArray(value.scenes) ? value.scenes : [];
  insist(
    scenesRaw.length <= MAX_SCENES,
    400,
    `\u5834\u9762\u306F${MAX_SCENES}\u500B\u307E\u3067\u3067\u3059\u3002`
  );
  const scenes = [];
  const seen = /* @__PURE__ */ new Set();
  for (const entry of scenesRaw) {
    const s = entry;
    insist(
      s && typeof s === "object" && typeof s.id === "string" && s.id !== "",
      400,
      "\u5834\u9762\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    insist(!seen.has(s.id), 400, "\u5834\u9762\u304C\u91CD\u306A\u3063\u3066\u3044\u307E\u3059\u3002");
    seen.add(s.id);
    scenes.push({
      id: s.id,
      label: cleanLabel(s.label, "\u5834\u9762\u306E\u540D\u524D")
    });
  }
  insist(
    value.sceneMode === void 0 || value.sceneMode === "teacher" || value.sceneMode === "free",
    400,
    "\u5834\u9762\u306E\u9032\u3081\u65B9\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
  );
  insist(
    value.scale === void 0 || value.scale === "none" || value.scale === "s5" || value.scale === "s10",
    400,
    "\u76EE\u76DB\u308A\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
  );
  const definition = {
    title,
    xMin: "",
    xMax: "",
    yMin: "",
    yMax: "",
    scale: value.scale ?? "none",
    vertical: value.vertical === true,
    meterStyle: "faces",
    nameA: "",
    nameB: "",
    zones: [],
    cardColors: [],
    scenes,
    sceneMode: scenes.length ? value.sceneMode === "free" ? "free" : "teacher" : "teacher",
    reason: value.reason === true,
    lines: []
  };
  if (t === "axis2" || t === "axis1" || t === "emotion") {
    definition.xMin = cleanLabel(value.xMin, "\u8EF8\u306E\u5DE6\u7AEF\uFF08\u4E0B\u7AEF\uFF09\u306E\u8A00\u8449");
    definition.xMax = cleanLabel(value.xMax, "\u8EF8\u306E\u53F3\u7AEF\uFF08\u4E0A\u7AEF\uFF09\u306E\u8A00\u8449");
  }
  if (t === "emotion")
    definition.meterStyle = value.meterStyle === "gauge" ? "gauge" : "faces";
  if (t === "axis2") {
    definition.yMin = cleanLabel(value.yMin, "\u7E26\u8EF8\u306E\u4E0B\u7AEF\u306E\u8A00\u8449");
    definition.yMax = cleanLabel(value.yMax, "\u7E26\u8EF8\u306E\u4E0A\u7AEF\u306E\u8A00\u8449");
  }
  if (t === "ratio") {
    definition.nameA = cleanLabel(value.nameA, "1\u3064\u3081\u306E\u6C17\u6301\u3061\u306E\u540D\u524D");
    definition.nameB = cleanLabel(value.nameB, "2\u3064\u3081\u306E\u6C17\u6301\u3061\u306E\u540D\u524D");
  }
  if (t === "curve") {
    const ID_OK = /^[A-Za-z0-9-]+$/;
    for (const s of scenes)
      insist(
        ID_OK.test(s.id) && s.id.length <= 64,
        400,
        "\u5834\u9762\u306EID\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
      );
    definition.yMin = cleanLabel(value.yMin, "\u7E26\u8EF8\u306E\u4E0B\u7AEF\u306E\u8A00\u8449");
    definition.yMax = cleanLabel(value.yMax, "\u7E26\u8EF8\u306E\u4E0A\u7AEF\u306E\u8A00\u8449");
    definition.sceneMode = "free";
    definition.reason = true;
    insist(
      scenes.length >= 1,
      400,
      "\u5FC3\u60C5\u66F2\u7DDA\u306B\u306F\u5834\u9762\u304C1\u3064\u4EE5\u4E0A\u5FC5\u8981\u3067\u3059\u3002"
    );
    insist(
      value.lines === void 0 || Array.isArray(value.lines),
      400,
      "\u7DDA\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
    const linesRaw = Array.isArray(value.lines) ? value.lines : [];
    insist(
      linesRaw.length >= 1 && linesRaw.length <= 3,
      400,
      "\u7DDA\u306F1\u301C3\u672C\u3067\u3059\u3002"
    );
    const lines = [];
    const seenLines = /* @__PURE__ */ new Set();
    for (const entry of linesRaw) {
      const s = entry;
      insist(
        s && typeof s === "object" && typeof s.id === "string" && /^[A-Za-z0-9-]+$/.test(s.id) && s.id.length <= 64,
        400,
        "\u7DDA\u306E\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
      );
      insist(!seenLines.has(s.id), 400, "\u7DDA\u304C\u91CD\u306A\u3063\u3066\u3044\u307E\u3059\u3002");
      seenLines.add(s.id);
      lines.push({
        id: s.id,
        label: cleanLabel(s.label, "\u7DDA\u306E\u540D\u524D")
      });
    }
    definition.lines = lines;
  }
  return { template: t, definition };
}
var XCHART_OLD_DEFAULTS = ["\u5DE6\u4E0A", "\u53F3\u4E0A", "\u5DE6\u4E0B", "\u53F3\u4E0B"];
function migrateXChartLabels(template, zones) {
  if (template !== "xchart" || zones.length !== 4) return zones;
  const spec = BOARD_ZONE_SPECS.xchart;
  const byId = new Map(zones.map((z) => [z.id, z.label]));
  if (!spec.every((zone, i2) => byId.get(zone.id) === XCHART_OLD_DEFAULTS[i2]))
    return zones;
  return zones.map((z) => ({
    ...z,
    label: spec.find((s) => s.id === z.id)?.label ?? z.label
  }));
}

// src/thinkingBinding.ts
function parseThinkingBinding(value) {
  const v = value;
  if (!v || typeof v.deckId !== "string" || typeof v.toolId !== "string" || !/^[a-f0-9-]{36}$/.test(v.deckId) || !/^[a-f0-9-]{36}$/.test(v.toolId) || typeof v.title !== "string" || !v.title.trim() || v.title.length > 100 || v.unit !== "individual" && v.unit !== "group" && v.unit !== "class") {
    throw new Error("\u30B9\u30E9\u30A4\u30C9\u5185\u601D\u8003\u30C4\u30FC\u30EB\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  }
  const { template, definition } = parseThinkingDefinition(
    v.template,
    v.definition
  );
  return {
    deckId: v.deckId,
    toolId: v.toolId,
    title: v.title,
    template,
    unit: v.unit,
    definition
  };
}
function parseThinkingBindingLenient(value) {
  try {
    return parseThinkingBinding(value);
  } catch {
    const v = value;
    if (!v || typeof v.deckId !== "string" || typeof v.toolId !== "string" || !/^[a-f0-9-]{36}$/.test(v.deckId) || !/^[a-f0-9-]{36}$/.test(v.toolId) || typeof v.title !== "string" || !v.title.trim() || v.title.length > 100 || v.unit !== "individual" && v.unit !== "group" && v.unit !== "class" || typeof v.template !== "string" || !v.template) {
      throw new Error("\u30B9\u30E9\u30A4\u30C9\u5185\u601D\u8003\u30C4\u30FC\u30EB\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
    }
    return {
      deckId: v.deckId,
      toolId: v.toolId,
      title: v.title,
      template: v.template,
      unit: v.unit,
      definition: {
        title: v.title,
        xMin: "",
        xMax: "",
        yMin: "",
        yMax: "",
        scale: "none",
        vertical: false,
        nameA: "",
        nameB: "",
        zones: [],
        cardColors: [],
        scenes: [],
        sceneMode: "teacher",
        reason: false,
        lines: []
      }
    };
  }
}

// src/prevAnswer.ts
var UUID = /^[a-f0-9-]{36}$/;
function parsePrevAnswerBinding(value) {
  const v = value;
  if (!v || typeof v.deckId !== "string" || typeof v.refId !== "string" || !UUID.test(v.deckId) || !UUID.test(v.refId) || v.source !== "worksheet" && v.source !== "survey" && v.source !== "thinking" || typeof v.title !== "string" || !v.title.trim() || v.title.length > 100 || typeof v.label !== "string" || v.label.length > 100)
    throw new Error("\u524D\u306E\u56DE\u7B54\u306E\u90E8\u54C1\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  if (v.source === "worksheet") {
    if (typeof v.fieldId !== "string" || !v.fieldId || v.fieldId.length > 64)
      throw new Error("\u524D\u306E\u56DE\u7B54\u306E\u90E8\u54C1\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
    return {
      deckId: v.deckId,
      source: v.source,
      refId: v.refId,
      fieldId: v.fieldId,
      title: v.title,
      label: v.label
    };
  }
  if (v.source === "thinking") {
    if (typeof v.sceneId !== "string" || !v.sceneId || v.sceneId.length > 64)
      throw new Error("\u524D\u306E\u56DE\u7B54\u306E\u90E8\u54C1\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
    return {
      deckId: v.deckId,
      source: v.source,
      refId: v.refId,
      sceneId: v.sceneId,
      title: v.title,
      label: v.label
    };
  }
  return {
    deckId: v.deckId,
    source: v.source,
    refId: v.refId,
    title: v.title,
    label: v.label
  };
}
function parsePrevAnswerBindingLenient(value) {
  try {
    return parsePrevAnswerBinding(value);
  } catch {
    return void 0;
  }
}

// src/embedBinding.ts
var EMBED_VALUE_TYPES = [
  "text",
  "image",
  "choice",
  "choices",
  "check",
  "order",
  "numbers"
];
var EMBED_MAX_OUTPUTS = 10;
var EMBED_LABEL_MAX = 60;
var EMBED_MAX_LINKS = 20;
var OUTPUT_KEY = /^[A-Za-z0-9_-]{1,40}$/;
var UUID2 = /^[a-f0-9-]{36}$/;
var FIELD_ID = /^[a-zA-Z0-9_-]{1,60}$/;
function isEmbedOutputKey(value) {
  return typeof value === "string" && OUTPUT_KEY.test(value);
}
function isEmbedValueType(value) {
  return typeof value === "string" && EMBED_VALUE_TYPES.includes(value);
}
function parseDeclLabels(value, maxCount, maxLength) {
  if (!Array.isArray(value)) return void 0;
  const out = [];
  for (const item of value) {
    if (out.length >= maxCount) break;
    if (typeof item !== "string") continue;
    const text = item.trim().slice(0, maxLength);
    if (text && !out.includes(text)) out.push(text);
  }
  return out.length ? out : void 0;
}
function parseEmbedDeclarations(value) {
  if (!Array.isArray(value)) return [];
  const result = [];
  for (const item of value) {
    if (result.length >= EMBED_MAX_OUTPUTS) break;
    const d = item;
    if (!d || typeof d !== "object" || !isEmbedOutputKey(d.key) || !isEmbedValueType(d.type) || result.some((x2) => x2.key === d.key))
      continue;
    const label = typeof d.label === "string" && d.label.trim() ? d.label.trim().slice(0, EMBED_LABEL_MAX) : d.key;
    const decl = { key: d.key, label, type: d.type };
    if (d.type === "choice" || d.type === "choices" || d.type === "order") {
      const options = parseDeclLabels(d.options, 10, EMBED_LABEL_MAX);
      if (options && options.length >= 2) decl.options = options;
    } else if (d.type === "numbers") {
      const axes = parseDeclLabels(d.axes, 10, 80);
      if (axes && axes.length >= 3) decl.axes = axes;
      const series = parseDeclLabels(d.series, 4, 80);
      if (series) decl.series = series;
      if (Number.isInteger(d.min) && Number.isInteger(d.max) && d.min >= 0 && d.max <= 100 && d.min < d.max) {
        decl.min = d.min;
        decl.max = d.max;
      }
    }
    result.push(decl);
  }
  return result;
}
function parseEmbedOutputs(value) {
  if (!Array.isArray(value)) return [];
  const result = [];
  for (const item of value) {
    if (result.length >= EMBED_MAX_LINKS) break;
    const l = item;
    if (!l || typeof l !== "object" || !isEmbedOutputKey(l.key) || typeof l.deckId !== "string" || !UUID2.test(l.deckId) || typeof l.worksheetId !== "string" || !UUID2.test(l.worksheetId) || typeof l.fieldId !== "string" || !FIELD_ID.test(l.fieldId) || result.some(
      (x2) => x2.deckId === l.deckId && x2.worksheetId === l.worksheetId && x2.fieldId === l.fieldId
    ))
      continue;
    result.push({
      key: l.key,
      deckId: l.deckId,
      worksheetId: l.worksheetId,
      fieldId: l.fieldId
    });
  }
  return result;
}
var EMBED_POSTER_MAX_CHARS = 54e4;
var POSTER_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
var EMBED_ERROR = "\u57CB\u3081\u8FBC\u3080\u30A2\u30D7\u30EA\u306EURL\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002";
function normalizeEmbedUrl(raw) {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text || text.length > 2048) throw new Error(EMBED_ERROR);
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error(EMBED_ERROR);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error(EMBED_ERROR);
  return url.toString();
}
function parseEmbedBinding(value) {
  const v = value;
  if (!v || typeof v.url !== "string") throw new Error(EMBED_ERROR);
  const binding = { url: normalizeEmbedUrl(v.url) };
  if (v.poster !== void 0) {
    if (typeof v.poster !== "string" || v.poster.length > EMBED_POSTER_MAX_CHARS || !POSTER_PATTERN.test(v.poster))
      throw new Error(EMBED_ERROR);
    binding.poster = v.poster;
  }
  const outputs = parseEmbedOutputs(v.outputs);
  if (outputs.length) binding.outputs = outputs;
  const declared = parseEmbedDeclarations(v.declared);
  if (declared.length) binding.declared = declared;
  if (v.keepState === true) binding.keepState = true;
  return binding;
}

// src/webLink.ts
function webLink(value) {
  const url = new URL(value.trim());
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
    throw new Error("http:// \u307E\u305F\u306F https:// \u3067\u59CB\u307E\u308BURL\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002");
  return url.href;
}

// src/structureData.ts
function parseAnchor(value) {
  const a = value;
  if (!a || typeof a !== "object" || typeof a.elementId !== "string" || !a.elementId.length || a.elementId.length > 100 || !["top", "right", "bottom", "left"].includes(a.side))
    throw new Error("\u7DDA\u306E\u63A5\u7D9A\u5148\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  return { elementId: a.elementId, side: a.side };
}

// src/richText.ts
var TEXT_FONTS = [
  "sans",
  "serif",
  "mono",
  "rounded",
  "klee",
  "yomogi",
  "ud",
  "brush",
  "shippori"
];
var RICH_FORMATS = [
  "bold",
  "italic",
  "underline",
  "strike",
  "color",
  "background",
  "size",
  "font",
  "align",
  "list",
  "lineheight"
];
function parseRichText(input, plain) {
  const fail = () => {
    throw new Error("\u6587\u5B57\u306E\u66F8\u5F0F\u30C7\u30FC\u30BF\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  };
  if (!Array.isArray(input) || input.length > 2e4) return fail();
  let length = 0;
  const ops = input.map((op) => {
    if (!op || typeof op !== "object" || typeof op.insert !== "string" || !op.insert.length || Object.keys(op).some((k) => !["insert", "attributes"].includes(k)))
      return fail();
    for (const char of op.insert)
      if (char.length === 1 && char.charCodeAt(0) >= 55296 && char.charCodeAt(0) <= 57343)
        return fail();
    length += op.insert.length;
    if (length > 10001) return fail();
    const attributes = {};
    if (op.attributes !== void 0) {
      if (!op.attributes || typeof op.attributes !== "object" || Array.isArray(op.attributes))
        return fail();
      for (const [key, value] of Object.entries(op.attributes)) {
        if (!RICH_FORMATS.includes(key)) return fail();
        if (["bold", "italic", "underline", "strike"].includes(key)) {
          if (typeof value !== "boolean") return fail();
        } else if (["color", "background"].includes(key)) {
          if (typeof value !== "string" || !/^#[\da-fA-F]{6}$/.test(value))
            return fail();
        } else if (key === "size") {
          if (typeof value !== "string" || !/^\d+px$/.test(value) || Number.parseInt(value) < 12 || Number.parseInt(value) > 120)
            return fail();
        } else if (key === "font") {
          if (!TEXT_FONTS.includes(value))
            return fail();
        } else if (key === "align") {
          if (!["center", "right", "justify"].includes(value))
            return fail();
        } else if (key === "list") {
          if (!["bullet", "ordered"].includes(value)) return fail();
        } else if (key === "lineheight") {
          if (!["1", "1.25", "1.5", "2"].includes(value))
            return fail();
        }
        if (["align", "list", "lineheight"].includes(key) && !/^\n+$/.test(op.insert))
          return fail();
        attributes[key] = value;
      }
    }
    return {
      insert: op.insert,
      ...Object.keys(attributes).length ? { attributes } : {}
    };
  });
  if (ops.map((o) => o.insert).join("") !== plain + "\n") return fail();
  const merged = [];
  for (const op of ops) {
    const last = merged.at(-1);
    if (last && JSON.stringify(last.attributes ?? {}) === JSON.stringify(op.attributes ?? {}))
      last.insert += op.insert;
    else merged.push(op);
  }
  return merged;
}

// src/imageData.ts
function parseCrop(value) {
  const c = value;
  if (!c || typeof c !== "object" || ![c.x, c.y, c.w, c.h].every(Number.isFinite) || c.x < 0 || c.y < 0 || c.w < 1e-5 || c.h < 1e-5 || c.x + c.w > 1.000001 || c.y + c.h > 1.000001)
    throw new Error("\u753B\u50CF\u306E\u5207\u308A\u629C\u304D\u7BC4\u56F2\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
  return { x: c.x, y: c.y, w: c.w, h: c.h };
}

// src/shapeCatalog.ts
var shapeCatalog = [
  { id: "rect", name: "\u56DB\u89D2", category: "\u57FA\u672C", path: "M2 2H98V98H2Z" },
  {
    id: "rounded",
    name: "\u89D2\u4E38\u56DB\u89D2",
    category: "\u57FA\u672C",
    path: "M16 2H84Q98 2 98 16V84Q98 98 84 98H16Q2 98 2 84V16Q2 2 16 2Z"
  },
  {
    id: "circle",
    name: "\u4E38",
    category: "\u57FA\u672C",
    path: "M50 2A48 48 0 1 1 49.99 2Z"
  },
  { id: "triangle", name: "\u4E09\u89D2", category: "\u57FA\u672C", path: "M50 2L98 98H2Z" },
  {
    id: "rightTriangle",
    name: "\u76F4\u89D2\u4E09\u89D2",
    category: "\u57FA\u672C",
    path: "M2 2L98 98H2Z"
  },
  {
    id: "diamond",
    name: "\u3072\u3057\u5F62",
    category: "\u57FA\u672C",
    path: "M50 2L98 50 50 98 2 50Z"
  },
  {
    id: "pentagon",
    name: "\u4E94\u89D2\u5F62",
    category: "\u57FA\u672C",
    path: "M50 2L98 38 80 98H20L2 38Z"
  },
  {
    id: "hexagon",
    name: "\u516D\u89D2\u5F62",
    category: "\u57FA\u672C",
    path: "M25 2H75L98 50 75 98H25L2 50Z"
  },
  {
    id: "parallelogram",
    name: "\u5E73\u884C\u56DB\u8FBA\u5F62",
    category: "\u57FA\u672C",
    path: "M25 2H98L75 98H2Z"
  },
  {
    id: "trapezoid",
    name: "\u53F0\u5F62",
    category: "\u57FA\u672C",
    path: "M25 2H75L98 98H2Z"
  },
  {
    id: "star",
    name: "\u661F",
    category: "\u57FA\u672C",
    path: "M50 2L62 35 98 36 70 58 80 94 50 73 20 94 30 58 2 36 38 35Z"
  },
  {
    id: "heart",
    name: "\u30CF\u30FC\u30C8",
    category: "\u57FA\u672C",
    path: "M50 96C-25 43 2-20 50 20C98-20 125 43 50 96Z"
  },
  {
    id: "cloud",
    name: "\u96F2",
    category: "\u57FA\u672C",
    path: "M22 85C-4 86-6 55 12 46C0 22 25 8 42 19C57-7 89 4 90 28C112 33 111 65 94 71C93 95 65 104 51 87C40 101 20 101 22 85Z"
  },
  {
    id: "arrow",
    name: "\u53F3\u77E2\u5370",
    category: "\u77E2\u5370",
    path: "M2 30H60V4L98 50 60 96V70H2Z"
  },
  {
    id: "leftArrow",
    name: "\u5DE6\u77E2\u5370",
    category: "\u77E2\u5370",
    path: "M98 30H40V4L2 50 40 96V70H98Z"
  },
  {
    id: "upArrow",
    name: "\u4E0A\u77E2\u5370",
    category: "\u77E2\u5370",
    path: "M30 98V40H4L50 2 96 40H70V98Z"
  },
  {
    id: "downArrow",
    name: "\u4E0B\u77E2\u5370",
    category: "\u77E2\u5370",
    path: "M30 2V60H4L50 98 96 60H70V2Z"
  },
  {
    id: "doubleArrow",
    name: "\u5DE6\u53F3\u77E2\u5370",
    category: "\u77E2\u5370",
    path: "M2 50L30 12V33H70V12L98 50 70 88V67H30V88Z"
  },
  {
    id: "chevron",
    name: "\u5C71\u5F62\u77E2\u5370",
    category: "\u77E2\u5370",
    path: "M2 2H58L98 50 58 98H2L42 50Z"
  },
  {
    id: "bubble",
    name: "\u5439\u304D\u51FA\u3057",
    category: "\u5439\u304D\u51FA\u3057",
    path: "M12 2H88Q98 2 98 12V68Q98 78 88 78H38L17 97 21 78H12Q2 78 2 68V12Q2 2 12 2Z"
  },
  {
    id: "ovalBubble",
    name: "\u4E38\u3044\u5439\u304D\u51FA\u3057",
    category: "\u5439\u304D\u51FA\u3057",
    path: "M25 82C-10 65-4 2 50 2C105 2 113 66 70 83L60 98 48 86C40 86 32 85 25 82Z"
  },
  {
    id: "thoughtBubble",
    name: "\u8003\u3048\u308B\u5439\u304D\u51FA\u3057",
    category: "\u5439\u304D\u51FA\u3057",
    path: "M22 72C0 73-3 46 12 39C2 19 23 7 38 16C52-5 80 4 81 23C103 25 108 51 89 63C88 82 62 90 49 76C39 87 21 87 22 72ZM19 86A5 5 0 1 0 19 96A5 5 0 1 0 19 86Z"
  },
  {
    id: "terminator",
    name: "\u958B\u59CB\u30FB\u7D42\u4E86",
    category: "\u30D5\u30ED\u30FC",
    path: "M25 2H75A25 48 0 0 1 75 98H25A25 48 0 0 1 25 2Z"
  },
  {
    id: "document",
    name: "\u66F8\u985E",
    category: "\u30D5\u30ED\u30FC",
    path: "M2 2H98V84C65 59 35 108 2 84Z"
  },
  {
    id: "cylinder",
    name: "\u30C7\u30FC\u30BF",
    category: "\u30D5\u30ED\u30FC",
    path: "M2 15C2-2 98-2 98 15V85C98 102 2 102 2 85ZM2 15C2 32 98 32 98 15"
  }
];
var shapeIds = shapeCatalog.map((s) => s.id);

// src/tableData.ts
var MAX_TABLE_AXIS = 12;
var MAX_CELL_TEXT = 2e3;
var CELL_STYLE_KEYS = [
  "fill",
  "color",
  "fontSize",
  "bold",
  "italic",
  "textAlign",
  "verticalAlign"
];
var cellKey = (row, column) => `${row}:${column}`;
function parseTable(value) {
  const fail = () => {
    throw new Error(
      "\u8868\u306F1\u301C12\u884C\u30FB1\u301C12\u5217\u3001\u30BB\u30EB\u306E\u6587\u5B57\u306F2000\u6587\u5B57\u4EE5\u5185\u306B\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
    );
  };
  if (!value || typeof value !== "object") return fail();
  const t = value;
  const axis = (a) => {
    if (!Array.isArray(a) || !a.length || a.length > MAX_TABLE_AXIS || a.some(
      (v) => typeof v !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(v)
    ) || new Set(a).size !== a.length)
      return fail();
    return [...a];
  };
  const rows = axis(t.rows), columns = axis(t.columns);
  if (typeof t.header !== "boolean" || !t.cells || typeof t.cells !== "object" || Array.isArray(t.cells))
    return fail();
  const keys = new Set(rows.flatMap((r) => columns.map((c) => cellKey(r, c))));
  const cells = Object.fromEntries(
    [...keys].map((key) => [key, ""])
  );
  for (const [key, text] of Object.entries(t.cells)) {
    if (!keys.has(key) || typeof text !== "string" || text.length > MAX_CELL_TEXT)
      return fail();
    cells[key] = text;
  }
  const styles = {};
  if (t.styles !== void 0) {
    if (!t.styles || typeof t.styles !== "object" || Array.isArray(t.styles))
      return fail();
    for (const [key, style] of Object.entries(t.styles)) {
      if (!keys.has(key) || !style || typeof style !== "object" || Array.isArray(style))
        return fail();
      const next = {};
      for (const [k, v] of Object.entries(style)) {
        if (!CELL_STYLE_KEYS.includes(k))
          return fail();
        if (k === "fill" || k === "color") {
          if (typeof v !== "string" || !/^#[0-9a-fA-F]{6}$/.test(v))
            return fail();
        }
        if (k === "fontSize" && (typeof v !== "number" || !Number.isFinite(v) || v < 12 || v > 72))
          return fail();
        if ((k === "bold" || k === "italic") && typeof v !== "boolean")
          return fail();
        if (k === "textAlign" && !["left", "center", "right"].includes(v))
          return fail();
        if (k === "verticalAlign" && !["top", "middle", "bottom"].includes(v))
          return fail();
        next[k] = v;
      }
      if (Object.keys(next).length) styles[key] = next;
    }
  }
  const sizes = (input, ids) => {
    if (input === void 0) return void 0;
    if (!input || typeof input !== "object" || Array.isArray(input))
      return fail();
    const result = {};
    for (const [id, v] of Object.entries(input)) {
      if (!ids.includes(id) || typeof v !== "number" || !Number.isFinite(v) || v < 0.25 || v > 8)
        return fail();
      result[id] = v;
    }
    return Object.keys(result).length ? result : void 0;
  };
  const widths = sizes(t.widths, columns), heights = sizes(t.heights, rows);
  return {
    rows,
    columns,
    cells,
    header: t.header,
    ...Object.keys(styles).length ? { styles } : {},
    ...widths ? { widths } : {},
    ...heights ? { heights } : {}
  };
}

// src/model.ts
var MAX_SLIDES2 = 1e3;
var MAX_FILE_BYTES = 5e7;
var W = 960;
var H = 540;
function parseDeck(input) {
  if (input.length > MAX_FILE_BYTES)
    throw new Error(
      `\u30D5\u30A1\u30A4\u30EB\u304C\u5927\u304D\u3059\u304E\u307E\u3059\uFF08${MAX_FILE_BYTES / 1e6}MB\u307E\u3067\uFF09\u3002`
    );
  const d = JSON.parse(input);
  const fail = () => {
    throw new Error("\u5BFE\u5FDC\u3059\u308BVHSlide\u30D5\u30A1\u30A4\u30EB\u3067\u306F\u3042\u308A\u307E\u305B\u3093\u3002");
  };
  const str2 = (v, limit = 1e4) => typeof v === "string" && v.length <= limit ? v : fail();
  const num = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : fail();
  const bool = (v) => typeof v === "boolean" ? v : fail();
  const color = (v) => /^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : fail();
  if (d?.version !== 1 || !Array.isArray(d.slides) || !d.slides.length || d.slides.length > MAX_SLIDES2)
    fail();
  let sheets;
  if (d.sheets !== void 0) {
    if (!Array.isArray(d.sheets) || !d.sheets.length || d.sheets.length > 50)
      fail();
    const seen = /* @__PURE__ */ new Set();
    sheets = d.sheets.map((sheet) => {
      const sheetId = str2(sheet?.id, 100), name = str2(sheet?.name, 80);
      if (!sheetId || !name.trim() || seen.has(sheetId)) fail();
      seen.add(sheetId);
      const labels = (value) => {
        if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 100)
          fail();
        const result2 = {};
        for (const [key, text] of Object.entries(
          value
        )) {
          if (!/^(0|[1-9][0-9]?)$/.test(key)) fail();
          result2[key] = str2(text, 80);
        }
        return result2;
      };
      const flags = (value) => {
        if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 100)
          fail();
        const result2 = {};
        for (const [key, flag] of Object.entries(
          value
        )) {
          if (!/^(0|[1-9][0-9]?)$/.test(key)) fail();
          if (bool(flag)) result2[key] = true;
        }
        return result2;
      };
      const identities = (value) => {
        const result2 = labels(value);
        const seen2 = /* @__PURE__ */ new Set();
        for (let i2 = 0; i2 < 100; i2++) {
          const value2 = result2[String(i2)] ?? String(i2);
          if (!value2 || seen2.has(value2)) fail();
          seen2.add(value2);
        }
        return result2;
      };
      return {
        id: sheetId,
        name,
        ...sheet.rowIds === void 0 ? {} : { rowIds: identities(sheet.rowIds) },
        ...sheet.columnIds === void 0 ? {} : { columnIds: identities(sheet.columnIds) },
        ...sheet.rowLabels === void 0 ? {} : { rowLabels: labels(sheet.rowLabels) },
        ...sheet.columnLabels === void 0 ? {} : { columnLabels: labels(sheet.columnLabels) },
        ...sheet.showRowAccounts === void 0 ? {} : { showRowAccounts: bool(sheet.showRowAccounts) },
        ...sheet.hiddenRows === void 0 ? {} : { hiddenRows: flags(sheet.hiddenRows) }
      };
    });
  }
  const ids = /* @__PURE__ */ new Set(), cells = /* @__PURE__ */ new Set();
  const id = (v) => {
    const value = str2(v, 100);
    if (!value || ids.has(value)) fail();
    ids.add(value);
    return value;
  };
  const slides = d.slides.map((s) => {
    if (!s || !Array.isArray(s.elements) || s.elements.length > 200) fail();
    const x2 = num(s.x, 0, 99), y = num(s.y, 0, 99), sheetId = s.sheetId === void 0 ? "main" : str2(s.sheetId, 100), cell = `${sheetId}:${x2},${y}`;
    if (sheets ? !sheets.some((sheet) => sheet.id === sheetId) : sheetId !== "main")
      fail();
    if (!Number.isInteger(x2) || !Number.isInteger(y) || cells.has(cell)) fail();
    cells.add(cell);
    return {
      id: id(s.id),
      ...s.sheetId === void 0 ? {} : { sheetId },
      x: x2,
      y,
      title: str2(s.title, 200),
      ...s.footerLabel === void 0 ? {} : { footerLabel: str2(s.footerLabel, 80) },
      ...s.speakerNotes === void 0 ? {} : { speakerNotes: str2(s.speakerNotes, 1e4) },
      ...s.hidden === void 0 || !bool(s.hidden) ? {} : { hidden: true },
      background: color(s.background),
      elements: s.elements.map((e) => {
        if (!e || !["text", "image", "shape", "table", "line", "chart"].includes(e.type))
          return fail();
        const base = {
          id: id(e.id),
          type: e.type,
          x: num(e.x, 0, W),
          y: num(e.y, 0, H),
          w: num(e.w, 20, W),
          h: num(e.h, 20, H)
        };
        if (e.worksheetResult !== void 0) {
          const b = e.worksheetResult;
          if (e.type !== "chart" || !b || typeof b.deckId !== "string" || typeof b.worksheetId !== "string" || !/^[a-f0-9-]{36}$/.test(b.deckId) || !/^[a-f0-9-]{36}$/.test(b.worksheetId) || typeof b.fieldId !== "string" || !/^[a-zA-Z0-9_-]{1,60}$/.test(b.fieldId) || e.surveyResult !== void 0)
            fail();
          base.worksheetResult = {
            deckId: b.deckId,
            worksheetId: b.worksheetId,
            fieldId: b.fieldId
          };
        }
        if (base.x + base.w > W + 0.1 || base.y + base.h > H + 0.1) fail();
        if (e.responseField !== void 0) {
          if (e.type !== "shape" || e.survey !== void 0 || e.worksheet !== void 0 || e.surveyResult !== void 0 || e.webbing !== void 0 || e.thinking !== void 0 || e.prevAnswer !== void 0 || e.embed !== void 0)
            fail();
          base.responseField = parseResponseField(e.responseField);
        }
        if (e.webbing !== void 0) {
          if (e.type !== "shape" || e.survey !== void 0 || e.worksheet !== void 0 || e.surveyResult !== void 0 || e.responseField !== void 0 || e.thinking !== void 0 || e.prevAnswer !== void 0 || e.embed !== void 0)
            fail();
          base.webbing = parseWebbingBinding(e.webbing);
        }
        if (e.thinking !== void 0) {
          if (e.type !== "shape" || e.survey !== void 0 || e.worksheet !== void 0 || e.surveyResult !== void 0 || e.responseField !== void 0 || e.webbing !== void 0 || e.prevAnswer !== void 0 || e.embed !== void 0)
            fail();
          base.thinking = parseThinkingBindingLenient(e.thinking);
        }
        if (e.prevAnswer !== void 0) {
          if (e.type !== "shape" || e.survey !== void 0 || e.worksheet !== void 0 || e.surveyResult !== void 0 || e.responseField !== void 0 || e.webbing !== void 0 || e.thinking !== void 0 || e.embed !== void 0)
            fail();
          const prev = parsePrevAnswerBindingLenient(e.prevAnswer);
          if (prev) base.prevAnswer = prev;
        }
        if (e.embed !== void 0) {
          if (e.type !== "shape" || e.survey !== void 0 || e.worksheet !== void 0 || e.surveyResult !== void 0 || e.responseField !== void 0 || e.webbing !== void 0 || e.thinking !== void 0 || e.prevAnswer !== void 0)
            fail();
          base.embed = parseEmbedBinding(e.embed);
        }
        if (e.surveyResult !== void 0) {
          const binding = parseSurveyResultBinding(e.surveyResult);
          if (e.worksheet !== void 0 || e.survey !== void 0 || (binding.part === "chart" ? e.type !== "chart" : e.type !== "text"))
            fail();
          base.surveyResult = binding;
        }
        if (e.formFontSize !== void 0) {
          if (e.worksheet === void 0 && e.survey === void 0) fail();
          base.formFontSize = num(e.formFontSize, 12, 60);
        }
        if (e.worksheet !== void 0) {
          if (e.type !== "shape" || e.survey !== void 0 || e.webbing !== void 0 || e.thinking !== void 0 || e.prevAnswer !== void 0 || e.embed !== void 0)
            fail();
          base.worksheet = parseWorksheetBinding(e.worksheet);
        }
        if (e.survey !== void 0) {
          if (e.type !== "shape" || e.webbing !== void 0 || e.thinking !== void 0 || e.prevAnswer !== void 0 || e.embed !== void 0)
            fail();
          base.survey = parseSurveyBinding(e.survey);
        }
        if (e.rotation !== void 0) {
          if (typeof e.rotation !== "number" || !Number.isFinite(e.rotation))
            fail();
          base.rotation = (e.rotation % 360 + 360) % 360;
        }
        for (const key of ["flipX", "flipY", "aspectLocked"])
          if (e[key] !== void 0) base[key] = bool(e[key]);
        if (e.opacity !== void 0) base.opacity = num(e.opacity, 0, 1);
        if (e.groupId !== void 0) {
          base.groupId = str2(e.groupId, 100);
          if (!base.groupId) fail();
        }
        if (e.link !== void 0) {
          if (!e.link || typeof e.link !== "object" || Object.keys(e.link).some((k) => k !== "slideId" && k !== "url"))
            fail();
          if (e.link.slideId !== void 0 === (e.link.url !== void 0))
            fail();
          if (e.link.url !== void 0)
            base.link = { url: webLink(str2(e.link.url, 2048)) };
          else {
            const slideId = str2(e.link.slideId, 100);
            if (!slideId) fail();
            base.link = { slideId };
          }
        }
        if (e.type === "chart") return { ...base, chart: parseChart(e.chart) };
        if (e.type === "text")
          return {
            ...base,
            text: str2(e.text),
            ...e.writingMode === void 0 ? {} : {
              writingMode: ["horizontal-tb", "vertical-rl"].includes(
                e.writingMode
              ) ? e.writingMode : fail()
            },
            ...e.richText === void 0 ? {} : { richText: parseRichText(e.richText, str2(e.text)) },
            fontSize: num(e.fontSize, 12, 120),
            ...e.bold === void 0 ? {} : { bold: bool(e.bold) },
            ...e.bullets === void 0 ? {} : { bullets: bool(e.bullets) },
            ...e.textAlign === void 0 ? {} : {
              textAlign: ["left", "center", "right"].includes(e.textAlign) ? e.textAlign : fail()
            },
            ...e.verticalAlign === void 0 ? {} : {
              verticalAlign: ["top", "middle", "bottom"].includes(
                e.verticalAlign
              ) ? e.verticalAlign : fail()
            },
            color: color(e.color),
            highlight: e.highlight === void 0 ? void 0 : color(e.highlight)
          };
        if (e.type === "table")
          return {
            ...base,
            table: parseTable(e.table),
            fontSize: num(e.fontSize, 12, 72),
            color: color(e.color),
            fill: color(e.fill),
            stroke: color(e.stroke),
            textAlign: e.textAlign === void 0 ? "left" : ["left", "center", "right"].includes(e.textAlign) ? e.textAlign : fail()
          };
        if (e.type === "image") {
          const src = str2(e.src, 12e6);
          if (!/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(
            src
          ) && !/^\/api\/decks\/[a-f0-9-]{36}\/assets\/[a-f0-9-]{36}$/.test(src))
            fail();
          return {
            ...base,
            src,
            ...e.drawing === void 0 ? {} : {
              drawing: (() => {
                if (!Array.isArray(e.drawing) || e.drawing.length > 1e3)
                  fail();
                let total = 0;
                return e.drawing.map((s2) => {
                  if (!s2 || !Array.isArray(s2.points) || !s2.points.length || (total += s2.points.length) > 5e4)
                    fail();
                  return {
                    points: s2.points.map((p) => ({
                      x: num(p.x, 0, 960),
                      y: num(p.y, 0, 540)
                    })),
                    ...s2.fillContours === void 0 ? {} : {
                      fillContours: (() => {
                        if (!Array.isArray(s2.fillContours) || !s2.fillContours.length || s2.fillContours.length > 1e4)
                          fail();
                        return s2.fillContours.map((c) => {
                          if (!Array.isArray(c) || c.length < 3 || (total += c.length) > 5e4)
                            fail();
                          return c.map((p) => ({
                            x: num(p.x, 0, 960),
                            y: num(p.y, 0, 540)
                          }));
                        });
                      })()
                    },
                    ...s2.erase === void 0 ? {} : {
                      erase: typeof s2.erase === "boolean" && !(s2.erase && s2.fillContours) ? s2.erase : fail()
                    },
                    ...s2.shape === void 0 ? {} : {
                      shape: ["line", "rectangle", "ellipse"].includes(
                        s2.shape
                      ) && !s2.erase && !s2.fillContours ? s2.shape : fail()
                    },
                    ...s2.fill === void 0 ? {} : {
                      fill: !s2.erase && !s2.fillContours ? s2.fill === "none" ? "none" : color(s2.fill) : fail()
                    },
                    ...s2.dash === void 0 ? {} : {
                      dash: ["solid", "dash", "dot"].includes(s2.dash) && !s2.erase && !s2.fillContours ? s2.dash : fail()
                    },
                    color: color(s2.color),
                    width: num(s2.width, 1, s2.erase ? 100 : 30)
                  };
                });
              })(),
              ...e.drawingTool === void 0 ? {} : {
                drawingTool: [
                  "select",
                  "pen",
                  "fill",
                  "eraser",
                  "line",
                  "rectangle",
                  "ellipse"
                ].includes(e.drawingTool) ? e.drawingTool : fail()
              },
              ...e.eraserWidth === void 0 ? {} : { eraserWidth: num(e.eraserWidth, 1, 100) },
              ...e.inkShapeFill === void 0 ? {} : {
                inkShapeFill: e.inkShapeFill === "none" ? "none" : color(e.inkShapeFill)
              },
              ...e.inkShapeDash === void 0 ? {} : {
                inkShapeDash: ["solid", "dash", "dot"].includes(
                  e.inkShapeDash
                ) ? e.inkShapeDash : fail()
              },
              stroke: e.stroke === void 0 ? "#173d38" : color(e.stroke),
              strokeWidth: e.strokeWidth === void 0 ? 5 : num(e.strokeWidth, 1, 30)
            },
            ...e.crop === void 0 ? {} : { crop: parseCrop(e.crop) },
            ...e.altText === void 0 ? {} : { altText: str2(e.altText, 500) }
          };
        }
        const lineStyle = {
          ...e.strokeWidth === void 0 ? {} : { strokeWidth: num(e.strokeWidth, 0, 20) },
          ...e.strokeDash === void 0 ? {} : {
            strokeDash: ["solid", "dash", "dot"].includes(e.strokeDash) ? e.strokeDash : fail()
          }
        };
        if (e.type === "line") {
          if (e.rotation !== void 0 && e.rotation !== 0 || e.flipX === true || e.flipY === true)
            fail();
          const points = {};
          for (const key of ["lineStart", "lineEnd"])
            if (e[key] !== void 0)
              points[key] = {
                x: num(e[key]?.x, 0, 100),
                y: num(e[key]?.y, 0, 100)
              };
          return {
            ...base,
            ...lineStyle,
            ...points,
            ...e.startAnchor === void 0 ? {} : { startAnchor: parseAnchor(e.startAnchor) },
            ...e.endAnchor === void 0 ? {} : { endAnchor: parseAnchor(e.endAnchor) },
            stroke: color(e.stroke),
            ...e.lineKind === void 0 ? {} : {
              lineKind: ["straight", "elbow", "curve"].includes(e.lineKind) ? e.lineKind : fail()
            },
            ...e.startArrow === void 0 ? {} : {
              startArrow: ["none", "triangle", "circle"].includes(
                e.startArrow
              ) ? e.startArrow : fail()
            },
            ...e.endArrow === void 0 ? {} : {
              endArrow: ["none", "triangle", "circle"].includes(e.endArrow) ? e.endArrow : fail()
            }
          };
        }
        if (!shapeIds.includes(e.shape)) fail();
        return {
          ...base,
          shape: e.shape,
          fill: e.fill === "none" ? "none" : color(e.fill),
          stroke: color(e.stroke),
          ...lineStyle,
          ...e.text === void 0 ? {} : {
            text: str2(e.text),
            ...e.richText === void 0 ? {} : { richText: parseRichText(e.richText, str2(e.text)) },
            ...e.bullets === void 0 ? {} : { bullets: bool(e.bullets) },
            ...e.highlight === void 0 ? {} : { highlight: color(e.highlight) },
            fontSize: num(e.fontSize ?? 24, 12, 120),
            color: color(e.color ?? "#173d38"),
            ...e.bold === void 0 ? {} : { bold: bool(e.bold) },
            textAlign: e.textAlign === void 0 ? "center" : ["left", "center", "right"].includes(e.textAlign) ? e.textAlign : fail(),
            verticalAlign: e.verticalAlign === void 0 ? "middle" : ["top", "middle", "bottom"].includes(e.verticalAlign) ? e.verticalAlign : fail()
          }
        };
      })
    };
  });
  for (const slide of slides)
    for (const e of slide.elements)
      for (const key of ["startAnchor", "endAnchor"]) {
        const a = e[key];
        if (a) {
          const target = slide.elements.find((t) => t.id === a.elementId);
          if (target?.type === "line" || a.elementId === e.id) fail();
        }
      }
  for (const sheet of sheets ?? [{ id: "main" }])
    if (!cells.has(`${sheet.id}:0,0`)) fail();
  const result = { version: 1, title: str2(d.title, 200), slides };
  if (d.guestPageCreation !== void 0)
    result.guestPageCreation = ["none", "append", "insert"].includes(
      d.guestPageCreation
    ) ? d.guestPageCreation : fail();
  if (d.restrictGuests !== void 0)
    result.restrictGuests = bool(d.restrictGuests);
  if (d.routes !== void 0) {
    if (!Array.isArray(d.routes) || d.routes.length > 30) fail();
    const ids2 = /* @__PURE__ */ new Set();
    result.routes = d.routes.map((r) => {
      const id2 = str2(r?.id, 100), name = str2(r?.name, 80);
      if (!id2 || !name.trim() || ids2.has(id2) || !Array.isArray(r.slides) || r.slides.length > 1e3)
        fail();
      ids2.add(id2);
      return { id: id2, name, slides: r.slides.map((id3) => str2(id3, 100)) };
    });
  }
  if (sheets) result.sheets = sheets;
  if (d.activeSheetId !== void 0) {
    const active = str2(d.activeSheetId, 100);
    if ((sheets ?? [{ id: "main" }]).some((sheet) => sheet.id === active))
      result.activeSheetId = active;
  }
  if (d.linkedRows !== void 0) result.linkedRows = bool(d.linkedRows);
  if (d.rowSelections !== void 0) {
    if (!Array.isArray(d.rowSelections) || d.rowSelections.length > MAX_SLIDES2 || !d.rowSelections.every(
      (id2) => typeof id2 === "string" && id2.length <= 100
    ))
      fail();
    const seenRows = /* @__PURE__ */ new Set();
    result.rowSelections = d.rowSelections.filter((id2) => {
      const page = slides.find((s) => s.id === id2);
      if (!page || seenRows.has(`${page.sheetId ?? "main"}:${page.y}`))
        return false;
      seenRows.add(`${page.sheetId ?? "main"}:${page.y}`);
      return true;
    });
  }
  return result;
}
function serializeDeck(deck) {
  const encoded = JSON.stringify(deck);
  if (new Blob([encoded]).size > MAX_FILE_BYTES)
    throw new Error(
      `\u4F5C\u54C1\u306F${MAX_FILE_BYTES / 1e6}MB\u307E\u3067\u3067\u3059\u3002\u753B\u50CF\u3084\u30DA\u30FC\u30B8\u3092\u6E1B\u3089\u3057\u3066\u304F\u3060\u3055\u3044\u3002`
    );
  return encoded;
}

// src/lessonEngine/build.ts
var W2 = 960;
var H2 = 540;
var MARGIN = 40;
var CONTENT_W = W2 - MARGIN * 2;
var INK = "#173d38";
var BODY = "#2f3b34";
var BOX_FILLS = [
  "#e8f1e6",
  "#e6eef7",
  "#fdf3e0",
  "#f9e8ee",
  "#ece8f7",
  "#e4f2ee"
];
function imageSize(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.length > 24 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71)
    return { w: view.getUint32(16), h: view.getUint32(20) };
  if (buf.length > 3 && buf[0] === 255 && buf[1] === 216) {
    let i2 = 2;
    while (i2 + 9 < buf.length) {
      if (buf[i2] !== 255) break;
      const marker = buf[i2 + 1];
      if (marker >= 192 && marker <= 207 && marker !== 196 && marker !== 204)
        return { w: view.getUint16(i2 + 7), h: view.getUint16(i2 + 5) };
      i2 += 2 + view.getUint16(i2 + 2);
    }
  }
  return null;
}
function imageMime(buf) {
  if (buf.length > 4 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71)
    return "image/png";
  if (buf.length > 3 && buf[0] === 255 && buf[1] === 216) return "image/jpeg";
  if (buf.length > 12 && buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70 && buf[8] === 87 && buf[9] === 69 && buf[10] === 66 && buf[11] === 80)
    return "image/webp";
  if (buf.length > 4 && buf[0] === 71 && buf[1] === 73 && buf[2] === 70)
    return "image/gif";
  return null;
}
function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 32768;
  for (let i2 = 0; i2 < bytes.length; i2 += chunk)
    binary += String.fromCharCode(...bytes.subarray(i2, i2 + chunk));
  return btoa(binary);
}
function buildLesson(spec, assets = /* @__PURE__ */ new Map(), options = {}) {
  const warnings = [];
  const errors = [];
  const seed = specSeed(spec);
  const fileDeckId = deterministicUuid(`${seed}:deck`);
  const worksheetId = deterministicUuid(`${seed}:worksheet`);
  let slideIndex = 0;
  let counter = 0;
  const nextId = () => deterministicUuid(`${seed}:e:${slideIndex}:${counter++}`);
  const sectionTitles = [];
  for (const f of spec.worksheet.fields)
    if (f.section && !sectionTitles.includes(f.section))
      sectionTitles.push(f.section);
  if (sectionTitles.length) {
    const missing = spec.worksheet.fields.filter((f) => !f.section);
    if (missing.length)
      errors.push({
        code: "SECTION_INCOMPLETE",
        path: "worksheet.fields",
        message: `\u30BB\u30AF\u30B7\u30E7\u30F3\u3092\u4F7F\u3046\u5834\u5408\u3001\u5168\u9805\u76EE\u306B\u30BB\u30AF\u30B7\u30E7\u30F3\u304C\u5FC5\u8981\u3067\u3059\u3002\u672A\u6307\u5B9A: ${missing.map((f) => f.id).join(", ")}`,
        actual: missing.map((f) => f.id).join(", "),
        aiHint: `Fields without a section: ${missing.map((f) => f.id).join(", ")}. Give every field a section or remove sections entirely.`
      });
  }
  const sectionId = (title) => `sec${sectionTitles.indexOf(title) + 1}`;
  const fields = spec.worksheet.fields.map((f) => ({
    id: f.id,
    label: f.label,
    kind: f.kind ?? "text",
    options: f.options ?? [],
    placeholder: f.placeholder ?? "",
    section: f.section ?? "",
    ...f.section ? { sectionId: sectionId(f.section) } : {},
    wide: f.wide ?? true
  }));
  const definition = parseWorksheet({
    title: spec.worksheet.title,
    description: spec.worksheet.description ?? "",
    ...sectionTitles.length ? { sections: sectionTitles.map((title) => ({ id: sectionId(title), title })) } : {},
    fields
  });
  const fieldById = new Map(definition.fields.map((f) => [f.id, f]));
  const placedOn = /* @__PURE__ */ new Map();
  const notePlacement = (fieldId, slideTitle, path) => {
    if (!fieldById.has(fieldId)) {
      errors.push({
        code: "UNKNOWN_FIELD_REF",
        path,
        message: `\u672A\u77E5\u306E\u30EF\u30FC\u30AF\u30B7\u30FC\u30C8\u9805\u76EE\u3067\u3059: ${fieldId}`,
        actual: fieldId,
        aiHint: `Field "${fieldId}" is referenced but not defined in worksheet.fields.`
      });
      return;
    }
    placedOn.set(fieldId, [...placedOn.get(fieldId) ?? [], slideTitle]);
  };
  const images = [];
  const frames = [];
  const responseElement = (field, h) => ({
    id: nextId(),
    type: "shape",
    shape: "rounded",
    x: 0,
    y: 0,
    w: CONTENT_W,
    h,
    fill: "#ffffff",
    stroke: "#a7c0ab",
    strokeWidth: 1,
    text: field.label,
    fontSize: 20,
    color: INK,
    responseField: {
      source: "worksheet",
      deckId: fileDeckId,
      worksheetId,
      field,
      showLabel: true
    }
  });
  const defaultFieldHeight = (f) => f.kind === "checkbox" ? 60 : f.kind === "radar" ? 230 : f.kind === "single" || f.kind === "multiple" ? 160 : 150;
  const textEl = (text, opts) => ({
    id: nextId(),
    type: "text",
    text,
    color: BODY,
    ...opts
  });
  const lookupAsset = (name) => assets.get(name) ?? assets.get(name.split("/").pop() ?? name);
  const buildSlide = (slideSpec) => {
    const elements = [];
    let cursor = 30;
    const put = (el, advance) => {
      elements.push(el);
      cursor += advance;
    };
    slideSpec.blocks.forEach((block, bi) => {
      const path = `slides[${slideIndex}].blocks[${bi}]`;
      switch (block.type) {
        case "title": {
          put(
            textEl(block.text, {
              x: MARGIN,
              y: cursor + 90,
              w: CONTENT_W,
              h: 90,
              fontSize: 42,
              bold: true,
              color: INK,
              textAlign: "center",
              verticalAlign: "middle"
            }),
            200
          );
          if (block.sub)
            put(
              textEl(block.sub, {
                x: MARGIN,
                y: cursor,
                w: CONTENT_W,
                h: 60,
                fontSize: 24,
                textAlign: "center",
                verticalAlign: "middle"
              }),
              80
            );
          break;
        }
        case "heading": {
          put(
            textEl(block.text, {
              x: MARGIN,
              y: cursor,
              w: CONTENT_W,
              h: 48,
              fontSize: 30,
              bold: true,
              color: INK,
              verticalAlign: "middle"
            }),
            62
          );
          break;
        }
        case "body": {
          const h = block.h ?? block.lines.length * 40 + 16;
          const el = textEl(block.lines.join("\n"), {
            x: block.x ?? MARGIN,
            y: block.y ?? cursor,
            w: block.w ?? CONTENT_W,
            h,
            fontSize: block.fontSize ?? 22,
            bullets: block.bullets ?? false,
            verticalAlign: "top"
          });
          if (block.y === void 0) put(el, h + 14);
          else elements.push(el);
          break;
        }
        case "question": {
          const field = fieldById.get(block.field);
          if (!field) {
            notePlacement(block.field, slideSpec.title, `${path}.field`);
            break;
          }
          notePlacement(field.id, slideSpec.title, `${path}.field`);
          if (block.prompt)
            put(
              textEl(block.prompt, {
                x: MARGIN,
                y: cursor,
                w: CONTENT_W,
                h: 44,
                fontSize: 24,
                bold: true,
                color: INK,
                verticalAlign: "middle"
              }),
              56
            );
          const h = block.h ?? defaultFieldHeight(field);
          const el = responseElement(field, h);
          el.x = block.x ?? MARGIN;
          el.y = block.y ?? cursor;
          el.w = block.w ?? CONTENT_W;
          if (block.y === void 0) put(el, h + 16);
          else elements.push(el);
          break;
        }
        case "checks": {
          if (block.heading)
            put(
              textEl(block.heading, {
                x: MARGIN,
                y: cursor,
                w: CONTENT_W,
                h: 40,
                fontSize: 22,
                bold: true,
                color: INK,
                verticalAlign: "middle"
              }),
              50
            );
          const cols2 = block.cols ?? 1;
          const gap = 14;
          const boxW = Math.floor((CONTENT_W - gap * (cols2 - 1)) / cols2);
          block.fields.forEach((id, i2) => {
            const field = fieldById.get(id);
            if (!field) {
              notePlacement(id, slideSpec.title, `${path}.fields`);
              return;
            }
            if (field.kind !== "checkbox") {
              errors.push({
                code: "CHECKS_FIELD_KIND",
                path: `${path}.fields`,
                slide: `\u30B9\u30E9\u30A4\u30C9${slideIndex + 1}\u300C${slideSpec.title}\u300D`,
                message: `checks \u306B\u306F checkbox \u9805\u76EE\u3060\u3051\u7F6E\u3051\u307E\u3059: ${id}`,
                actual: `${id} (${field.kind})`,
                aiHint: `Checks blocks can only place checkbox fields; "${id}" is "${field.kind}". Change the field kind to checkbox or use a question block.`
              });
              return;
            }
            notePlacement(id, slideSpec.title, `${path}.fields`);
            const el = responseElement(field, 54);
            el.w = boxW;
            el.x = MARGIN + i2 % cols2 * (boxW + gap);
            el.y = cursor + Math.floor(i2 / cols2) * 62;
            elements.push(el);
          });
          cursor += Math.ceil(block.fields.length / cols2) * 62 + 8;
          break;
        }
        case "chart": {
          const chart = parseChart({
            kind: block.kind ?? "bar",
            title: block.title,
            series: block.points.map((p, i2) => ({
              id: deterministicUuid(`${seed}:cs:${slideIndex}:${i2}`),
              label: p.label,
              value: p.value,
              color: p.color ?? chartColors[i2 % chartColors.length]
            })),
            showValues: block.showValues ?? true,
            showLegend: block.showLegend ?? false
          });
          const el = {
            id: nextId(),
            type: "chart",
            x: block.x ?? MARGIN,
            y: block.y ?? cursor,
            w: block.w ?? CONTENT_W,
            h: block.h ?? 300,
            chart
          };
          if (block.y === void 0) put(el, el.h + 16);
          else elements.push(el);
          break;
        }
        case "image": {
          const name = block.src ?? block.path;
          const asset = name ? lookupAsset(name) : void 0;
          if (!asset) {
            if (name && options.missingImage === "error") {
              errors.push({
                code: "IMAGE_MISSING",
                path: `${path}.src`,
                slide: `\u30B9\u30E9\u30A4\u30C9${slideIndex + 1}\u300C${slideSpec.title}\u300D`,
                message: `\u753B\u50CF\u300C${name}\u300D\u304C\u4ED8\u5C5E\u3057\u3066\u3044\u307E\u305B\u3093\u3002`,
                actual: name,
                aiHint: `Image "${name}" is referenced but not included. Include the file or remove the src to make it a frame.`
              });
              break;
            }
            const w2 = block.w ?? 440;
            const h2 = block.h ?? 260;
            const el2 = {
              id: nextId(),
              type: "shape",
              shape: "rounded",
              x: block.x ?? MARGIN + Math.round((CONTENT_W - w2) / 2),
              y: block.y ?? cursor,
              w: w2,
              h: h2,
              fill: "#fff7e6",
              stroke: "#c98a2d",
              strokeWidth: 2,
              text: [
                "\u753B\u50CF\u306E\u67A0\uFF08\u3042\u3068\u3067\u753B\u50CF\u3092\u5165\u308C\u3066\u304F\u3060\u3055\u3044\uFF09",
                block.note ? `\u5185\u5BB9: ${block.note}` : "",
                block.source ? `\u51FA\u5178: ${block.source}` : "",
                block.fileName ? `\u30D5\u30A1\u30A4\u30EB\u540D\u306E\u76EE\u5B89: ${block.fileName}` : "",
                name ? `\u30D5\u30A1\u30A4\u30EB\u540D\u306E\u76EE\u5B89: ${name.split("/").pop()}` : ""
              ].filter(Boolean).join("\n"),
              fontSize: 18,
              color: INK,
              textAlign: "center",
              verticalAlign: "middle"
            };
            frames.push({
              slideTitle: slideSpec.title,
              elementId: el2.id,
              note: block.note,
              source: block.source,
              fileName: block.fileName ?? (name ? name.split("/").pop() : void 0)
            });
            if (block.y === void 0) put(el2, h2 + 12);
            else elements.push(el2);
            if (block.caption)
              put(
                textEl(block.caption, {
                  x: MARGIN,
                  y: cursor,
                  w: CONTENT_W,
                  h: 30,
                  fontSize: 16,
                  textAlign: "center"
                }),
                38
              );
            break;
          }
          const buf = asset.bytes;
          const mime = imageMime(buf);
          if (!mime) {
            errors.push({
              code: "IMAGE_BAD_TYPE",
              path: `${path}.src`,
              slide: `\u30B9\u30E9\u30A4\u30C9${slideIndex + 1}\u300C${slideSpec.title}\u300D`,
              message: `\u753B\u50CF\u300C${name}\u300D\u306E\u5F62\u5F0F\u304C\u5BFE\u5FDC\u3057\u3066\u3044\u307E\u305B\u3093\uFF08PNG\uFF0FJPEG\uFF0FWebP\uFF0FGIF\u306E\u307F\uFF09\u3002`,
              actual: name,
              aiHint: `Image "${name}" is not PNG, JPEG, WebP or GIF data.`
            });
            break;
          }
          if (buf.length > MAX_IMAGE_BYTES) {
            errors.push({
              code: "IMAGE_TOO_LARGE",
              path: `${path}.src`,
              slide: `\u30B9\u30E9\u30A4\u30C9${slideIndex + 1}\u300C${slideSpec.title}\u300D`,
              message: `\u753B\u50CF\u300C${name}\u300D\u304C\u5927\u304D\u3059\u304E\u307E\u3059\uFF081\u679A6MB\u307E\u3067\uFF09\u3002`,
              actual: `${buf.length} bytes`,
              aiHint: `Image "${name}" is ${buf.length} bytes; the limit is ${MAX_IMAGE_BYTES} bytes per image.`
            });
            break;
          }
          images.push({ path: name, bytes: buf.length });
          if (buf.length > 15e5)
            warnings.push(
              `\u753B\u50CF\u304C\u5927\u304D\u3044\u305F\u3081\u3001\u7E2E\u5C0F\u3092\u691C\u8A0E\u3057\u3066\u304F\u3060\u3055\u3044\uFF08${(buf.length / 1e6).toFixed(1)}MB\uFF09: ${name}`
            );
          let w = block.w ?? 440;
          let h = block.h ?? 300;
          const size = imageSize(buf);
          if (size && !block.w && !block.h) {
            const scale = Math.min(w / size.w, 340 / size.h, 1);
            w = Math.round(size.w * scale);
            h = Math.round(size.h * scale);
          } else if (size && block.w && !block.h) {
            h = Math.round(block.w * size.h / size.w);
          } else if (size && block.h && !block.w) {
            w = Math.round(block.h * size.w / size.h);
          }
          const el = {
            id: nextId(),
            type: "image",
            x: block.x ?? MARGIN + Math.round((CONTENT_W - w) / 2),
            y: block.y ?? cursor,
            w,
            h,
            src: `data:${mime};base64,${bytesToBase64(buf)}`,
            altText: block.caption ?? ""
          };
          if (block.y === void 0) put(el, h + 12);
          else elements.push(el);
          if (block.caption)
            put(
              textEl(block.caption, {
                x: MARGIN,
                y: cursor,
                w: CONTENT_W,
                h: 30,
                fontSize: 16,
                textAlign: "center"
              }),
              38
            );
          break;
        }
        case "boxes": {
          if (block.heading)
            put(
              textEl(block.heading, {
                x: MARGIN,
                y: cursor,
                w: CONTENT_W,
                h: 40,
                fontSize: 22,
                bold: true,
                color: INK,
                verticalAlign: "middle"
              }),
              50
            );
          const cols2 = block.cols ?? block.items.length;
          const rows = Math.ceil(block.items.length / cols2);
          const gap = 14;
          const boxW = Math.floor((CONTENT_W - gap * (cols2 - 1)) / cols2);
          const boxH = block.boxH ?? 92;
          block.items.forEach((item, i2) => {
            const col = i2 % cols2;
            const row = Math.floor(i2 / cols2);
            elements.push({
              id: nextId(),
              type: "shape",
              shape: "rounded",
              x: MARGIN + col * (boxW + gap),
              y: cursor + row * (boxH + gap),
              w: boxW,
              h: boxH,
              fill: item.fill ?? BOX_FILLS[i2 % BOX_FILLS.length],
              stroke: "#b9c8bb",
              strokeWidth: 1,
              text: item.text,
              fontSize: 20,
              bold: true,
              color: INK,
              textAlign: "center",
              verticalAlign: "middle"
            });
          });
          cursor += rows * (boxH + gap) + 10;
          break;
        }
        case "worksheet": {
          elements.push({
            id: nextId(),
            type: "shape",
            shape: "rounded",
            x: 20,
            y: 15,
            w: 920,
            h: 510,
            fill: "#ffffff",
            stroke: "#dc8945",
            text: `\u30EF\u30FC\u30AF\u30B7\u30FC\u30C8\uFF1A${definition.title}`,
            fontSize: 20,
            color: INK,
            worksheet: { ...definition, deckId: fileDeckId, worksheetId }
          });
          for (const f of definition.fields)
            notePlacement(f.id, slideSpec.title, path);
          break;
        }
      }
    });
    if (cursor > H2 - 10 && elements.length > 1)
      warnings.push(
        `\u30B9\u30E9\u30A4\u30C9\u300C${slideSpec.title}\u300D\u306E\u5185\u5BB9\u304C\u7E26\u306B\u3042\u3075\u308C\u3066\u3044\u308B\u53EF\u80FD\u6027\u304C\u3042\u308A\u307E\u3059\uFF08~${cursor}px\uFF09`
      );
    const slide = {
      id: deterministicUuid(`${seed}:s:${slideIndex}`),
      x: slideSpec.at[0],
      y: slideSpec.at[1],
      title: slideSpec.title,
      background: slideSpec.background ?? "#ffffff",
      ...slideSpec.notes ? { speakerNotes: slideSpec.notes } : {},
      elements
    };
    slideIndex++;
    return slide;
  };
  const builtSlides = spec.slides.map(buildSlide);
  for (const slide of builtSlides)
    for (const el of slide.elements)
      if (el.x < 0 || el.y < 0 || el.x + el.w > W2 || el.y + el.h > H2)
        errors.push({
          code: "ELEMENT_OUT_OF_BOUNDS",
          path: "",
          slide: `\u30B9\u30E9\u30A4\u30C9\u300C${slide.title}\u300D`,
          message: `\u30B9\u30E9\u30A4\u30C9\u300C${slide.title}\u300D\u306E\u8981\u7D20\u304C\u753B\u9762\uFF08960x540\uFF09\u304B\u3089\u306F\u307F\u51FA\u3057\u3066\u3044\u307E\u3059: ${el.type} x=${el.x} y=${el.y} w=${el.w} h=${el.h}\u3002\u753B\u50CF\u3084\u56DE\u7B54\u6B04\u3092\u5C0F\u3055\u304F\u3059\u308B\u304B\u3001\u30D6\u30ED\u30C3\u30AF\u3092\u5206\u3051\u3066\u304F\u3060\u3055\u3044\u3002`,
          actual: `${el.type} x=${el.x} y=${el.y} w=${el.w} h=${el.h}`,
          aiHint: `An element on slide "${slide.title}" exceeds the 960x540 canvas (${el.type} x=${el.x} y=${el.y} w=${el.w} h=${el.h}). Make it smaller or split the slide.`
        });
  if (errors.length) throw new LessonSpecError(errors);
  const rawDeck = { version: 1, title: spec.title, slides: builtSlides };
  const deck = parseDeck(serializeDeck(rawDeck));
  for (const f of definition.fields)
    if (!placedOn.has(f.id))
      warnings.push(
        `\u9805\u76EE\u300C${f.label}\u300D(${f.id}) \u306F\u3069\u306E\u30B9\u30E9\u30A4\u30C9\u306B\u3082\u914D\u7F6E\u3055\u308C\u3066\u3044\u307E\u305B\u3093\uFF08\u30EF\u30FC\u30AF\u30B7\u30FC\u30C8\u5168\u4F53\u30DA\u30FC\u30B8\u306B\u3082\u672A\u914D\u7F6E\u306A\u3089\u8FFD\u52A0\u3057\u3066\u304F\u3060\u3055\u3044\uFF09`
      );
  return {
    deck,
    report: {
      slides: spec.slides.map((s) => ({
        title: s.title,
        at: s.at,
        blocks: s.blocks.map((b) => b.type)
      })),
      fields: definition.fields.map((f) => ({
        id: f.id,
        label: f.label,
        placedOn: placedOn.get(f.id) ?? []
      })),
      images,
      frames,
      warnings,
      seed,
      engineVersion: ENGINE_VERSION
    }
  };
}

// src/lessonEngine/report.ts
function teacherErrorLines(errors) {
  return errors.map((e) => {
    const where = e.slide ?? (e.path ? `\uFF08${e.path}\uFF09` : "");
    return `${where ? `${where}: ` : ""}${e.message}`;
  });
}
function specExcerpt(errors) {
  const codes = new Set(errors.map((e) => e.code));
  const lines = [];
  if (codes.has("NOT_LESSONSPEC") || codes.has("SPEC_PARSE_ERROR") || codes.has("OUTPUT_TRUNCATED"))
    lines.push(
      `LessonSpec\u306E\u5148\u982D\u306F\u5FC5\u305A\u6B21\u306E\u5F62\u306B\u3057\u3066\u304F\u3060\u3055\u3044: {"format": "${LESSONSPEC_FORMAT}", "specVersion": ${LESSONSPEC_VERSION}, "title": "...", "worksheet": {...}, "slides": [...]}`
    );
  if (codes.has("UNKNOWN_BLOCK_TYPE") || codes.has("UNKNOWN_FIELD_REF") || codes.has("CHECKS_FIELD_KIND"))
    lines.push(
      `\u4F7F\u3048\u308B\u30D6\u30ED\u30C3\u30AF\u7A2E\u5225\u306F\u6B21\u306E\u3068\u304A\u308A\u3067\u3059: ${BLOCK_TYPES.join(", ")}\u3002question\u30D6\u30ED\u30C3\u30AF\u306F worksheet.fields \u306B\u3042\u308B id \u3092 field \u306B\u6307\u5B9A\u3057\u307E\u3059\u3002checks\u30D6\u30ED\u30C3\u30AF\u306B\u306F checkbox \u7A2E\u985E\u306E\u9805\u76EE\u3060\u3051\u3092\u7F6E\u3051\u307E\u3059\u3002`
    );
  if (codes.has("UNKNOWN_FIELD_KIND") || codes.has("MISSING_WORKSHEET") || codes.has("DUPLICATE_FIELD_ID") || codes.has("SECTION_INCOMPLETE"))
    lines.push(
      `\u30EF\u30FC\u30AF\u30B7\u30FC\u30C8\u9805\u76EE\u306E\u7A2E\u985E\u306F\u6B21\u306E\u3068\u304A\u308A\u3067\u3059: ${FIELD_KINDS.join(", ")}\u3002\u9805\u76EE\u306E id \u306F\u91CD\u8907\u3055\u305B\u306A\u3044\u3067\u304F\u3060\u3055\u3044\u3002section \u3092\u4F7F\u3046\u5834\u5408\u306F\u5168\u9805\u76EE\u306B\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002`
    );
  if (codes.has("CHART_DATA_INVALID"))
    lines.push(
      `chart\u30D6\u30ED\u30C3\u30AF\u306E points \u306F [{"label": "\u6587\u5B57\u5217", "value": \u6570\u5024}] \u306E\u5F62\u3067\u30011\u4EF6\u4EE5\u4E0A\u5FC5\u8981\u3067\u3059\u3002`
    );
  if (codes.has("IMAGE_MISSING") || codes.has("IMAGE_TOO_LARGE") || codes.has("IMAGE_BAD_TYPE"))
    lines.push(
      `\u753B\u50CF\u306F PNG\uFF0FJPEG\uFF0FWebP\uFF0FGIF \u30671\u679A6MB\u307E\u3067\u3067\u3059\u3002\u30D5\u30A1\u30A4\u30EB\u3092\u540C\u68B1\u3067\u304D\u306A\u3044\u5834\u5408\u306F src \u3092\u66F8\u304B\u305A\u3001note\uFF08\u5185\u5BB9\uFF09\u3068 source\uFF08\u51FA\u5178\uFF09\u3060\u3051\u306E\u300C\u753B\u50CF\u306E\u67A0\u300D\u306B\u3057\u3066\u304F\u3060\u3055\u3044\u3002`
    );
  if (codes.has("ELEMENT_OUT_OF_BOUNDS"))
    lines.push(
      `\u30B9\u30E9\u30A4\u30C9\u306E\u753B\u9762\u306F 960x540 \u3067\u3059\u3002\u8981\u7D20\u304C\u306F\u307F\u51FA\u3059\u5834\u5408\u306F\u3001\u753B\u50CF\u3084\u56DE\u7B54\u6B04\u3092\u5C0F\u3055\u304F\u3059\u308B\u304B\u3001\u30B9\u30E9\u30A4\u30C9\u3092\u5206\u3051\u3066\u304F\u3060\u3055\u3044\u3002`
    );
  return lines;
}
function buildFixRequest(errors) {
  const lines = [
    "VHSlide\u306ELessonSpec\u306B\u554F\u984C\u304C\u3042\u308A\u3001\u53D6\u308A\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u6388\u696D\u5185\u5BB9\u306F\u5909\u3048\u305A\u3001\u6307\u6458\u7B87\u6240\u3060\u3051\u3092\u76F4\u3057\u3066\u3001\u30D5\u30A1\u30A4\u30EB\u5168\u4F53\u3092\u3082\u3046\u4E00\u5EA6\u51FA\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
    "",
    "",
    ...errors.map((e, i2) => {
      const parts = [`${i2 + 1}. [${e.code}] ${e.message}`];
      if (e.path) parts.push(`\u5834\u6240: ${e.path}`);
      if (e.actual !== void 0) parts.push(`\u5B9F\u969B\u306E\u5024: ${e.actual}`);
      if (e.expected !== void 0) parts.push(`\u4F7F\u3048\u308B\u5024: ${e.expected}`);
      if (e.aiHint) parts.push(`\u76F4\u3057\u65B9: ${e.aiHint}`);
      return parts.join("\n ");
    })
  ];
  const excerpt = specExcerpt(errors);
  if (excerpt.length) {
    lines.push("", "", ...excerpt.map((l) => `- ${l}`));
  }
  lines.push(
    "",
    "\u51FA\u529B\u306FJSON\u306E\u307F\u306B\u3057\u3066\u304F\u3060\u3055\u3044\uFF08\u8AAC\u660E\u6587\u3084\u30B3\u30FC\u30C9\u30D5\u30A7\u30F3\u30B9\u306F\u4ED8\u3051\u306A\u3044\uFF09\u3002\u9014\u4E2D\u3067\u7701\u7565\u305B\u305A\u3001\u30D5\u30A1\u30A4\u30EB\u5168\u4F53\u3092\u51FA\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
  );
  return lines.join("\n");
}

// src/lessonEngine/schema.ts
var lessonSpecSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://vhslide.example/lessonspec/1",
  title: "VHSlide LessonSpec",
  type: "object",
  required: ["format", "specVersion", "title", "worksheet", "slides"],
  properties: {
    format: { const: LESSONSPEC_FORMAT },
    specVersion: { const: LESSONSPEC_VERSION },
    title: { type: "string", minLength: 1 },
    memo: true,
    worksheet: {
      type: "object",
      required: ["title", "fields"],
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        fields: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            required: ["id", "label"],
            properties: {
              id: { type: "string", minLength: 1 },
              label: { type: "string", minLength: 1 },
              kind: { enum: [...FIELD_KINDS] },
              options: { type: "array", items: { type: "string" } },
              placeholder: { type: "string" },
              section: { type: "string" },
              wide: { type: "boolean" },
              height: { type: "number" }
            }
          }
        }
      }
    },
    slides: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["title", "at", "blocks"],
        properties: {
          title: { type: "string" },
          at: {
            type: "array",
            items: { type: "number" },
            minItems: 2,
            maxItems: 2
          },
          notes: { type: "string" },
          background: { type: "string" },
          blocks: {
            type: "array",
            items: {
              type: "object",
              required: ["type"],
              properties: {
                type: { enum: [...BLOCK_TYPES] }
              }
            }
          }
        }
      }
    }
  }
};

// node_modules/fflate/esm/index.mjs
import { createRequire } from "module";
var require2 = createRequire("/");
var _a;
var Worker;
var isMarkedAsUntransferable;
try {
  _a = require2("worker_threads"), Worker = _a.Worker, isMarkedAsUntransferable = _a.isMarkedAsUntransferable;
} catch (e) {
}
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i2 = 0; i2 < 31; ++i2) {
    b[i2] = start += 1 << eb[i2 - 1];
  }
  var r = new i32(b[30]);
  for (var i2 = 1; i2 < 30; ++i2) {
    for (var j = b[i2]; j < b[i2 + 1]; ++j) {
      r[j] = j - b[i2] << 5 | i2;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var x;
var i;
var hMap = (function(cd, mb, r) {
  var s = cd.length;
  var i2 = 0;
  var l = new u16(mb);
  for (; i2 < s; ++i2) {
    if (cd[i2])
      ++l[cd[i2] - 1];
  }
  var le = new u16(mb);
  for (i2 = 1; i2 < mb; ++i2) {
    le[i2] = le[i2 - 1] + l[i2 - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        var sv = i2 << 4 | cd[i2];
        var r_1 = mb - cd[i2];
        var v = le[cd[i2] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        co[i2] = rev[le[cd[i2] - 1]++] >> 15 - cd[i2];
      }
    }
  }
  return co;
});
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flm = /* @__PURE__ */ hMap(flt, 9, 0);
var fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
  // determined by unknown compression method
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var wbits = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
};
var wbits16 = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
  d[o + 2] |= v >> 16;
};
var hTree = function(d, mb) {
  var t = [];
  for (var i2 = 0; i2 < d.length; ++i2) {
    if (d[i2])
      t.push({ s: i2, f: d[i2] });
  }
  var s = t.length;
  var t2 = t.slice();
  if (!s)
    return { t: et, l: 0 };
  if (s == 1) {
    var v = new u8(t[0].s + 1);
    v[t[0].s] = 1;
    return { t: v, l: 1 };
  }
  t.sort(function(a, b) {
    return a.f - b.f;
  });
  t.push({ s: -1, f: 25001 });
  var l = t[0], r = t[1], i0 = 0, i1 = 1, i22 = 2;
  t[0] = { s: -1, f: l.f + r.f, l, r };
  while (i1 != s - 1) {
    l = t[t[i0].f < t[i22].f ? i0++ : i22++];
    r = t[i0 != i1 && t[i0].f < t[i22].f ? i0++ : i22++];
    t[i1++] = { s: -1, f: l.f + r.f, l, r };
  }
  var maxSym = t2[0].s;
  for (var i2 = 1; i2 < s; ++i2) {
    if (t2[i2].s > maxSym)
      maxSym = t2[i2].s;
  }
  var tr = new u16(maxSym + 1);
  var mbt = ln(t[i1 - 1], tr, 0);
  if (mbt > mb) {
    var i2 = 0, dt = 0;
    var lft = mbt - mb, cst = 1 << lft;
    t2.sort(function(a, b) {
      return tr[b.s] - tr[a.s] || a.f - b.f;
    });
    for (; i2 < s; ++i2) {
      var i2_1 = t2[i2].s;
      if (tr[i2_1] > mb) {
        dt += cst - (1 << mbt - tr[i2_1]);
        tr[i2_1] = mb;
      } else
        break;
    }
    dt >>= lft;
    while (dt > 0) {
      var i2_2 = t2[i2].s;
      if (tr[i2_2] < mb)
        dt -= 1 << mb - tr[i2_2]++ - 1;
      else
        ++i2;
    }
    for (; i2 >= 0 && dt; --i2) {
      var i2_3 = t2[i2].s;
      if (tr[i2_3] == mb) {
        --tr[i2_3];
        ++dt;
      }
    }
    mbt = mb;
  }
  return { t: new u8(tr), l: mbt };
};
var ln = function(n, l, d) {
  return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
};
var lc = function(c) {
  var s = c.length;
  while (s && !c[--s])
    ;
  var cl = new u16(++s);
  var cli = 0, cln = c[0], cls = 1;
  var w = function(v) {
    cl[cli++] = v;
  };
  for (var i2 = 1; i2 <= s; ++i2) {
    if (c[i2] == cln && i2 != s)
      ++cls;
    else {
      if (!cln && cls > 2) {
        for (; cls > 138; cls -= 138)
          w(32754);
        if (cls > 2) {
          w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
          cls = 0;
        }
      } else if (cls > 3) {
        w(cln), --cls;
        for (; cls > 6; cls -= 6)
          w(8304);
        if (cls > 2)
          w(cls - 3 << 5 | 8208), cls = 0;
      }
      while (cls--)
        w(cln);
      cls = 1;
      cln = c[i2];
    }
  }
  return { c: cl.subarray(0, cli), n: s };
};
var clen = function(cf, cl) {
  var l = 0;
  for (var i2 = 0; i2 < cl.length; ++i2)
    l += cf[i2] * cl[i2];
  return l;
};
var wfblk = function(out, pos, dat) {
  var s = dat.length;
  var o = shft(pos + 2);
  out[o] = s & 255;
  out[o + 1] = s >> 8;
  out[o + 2] = out[o] ^ 255;
  out[o + 3] = out[o + 1] ^ 255;
  for (var i2 = 0; i2 < s; ++i2)
    out[o + i2 + 4] = dat[i2];
  return (o + 4 + s) * 8;
};
var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
  wbits(out, p++, final);
  ++lf[256];
  var _a2 = hTree(lf, 15), dlt = _a2.t, mlb = _a2.l;
  var _b2 = hTree(df, 15), ddt = _b2.t, mdb = _b2.l;
  var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
  var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
  var lcfreq = new u16(19);
  for (var i2 = 0; i2 < lclt.length; ++i2)
    ++lcfreq[lclt[i2] & 31];
  for (var i2 = 0; i2 < lcdt.length; ++i2)
    ++lcfreq[lcdt[i2] & 31];
  var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
  var nlcc = 19;
  for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
    ;
  var flen = bl + 5 << 3;
  var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
  var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
  if (bs >= 0 && flen <= ftlen && flen <= dtlen)
    return wfblk(out, p, dat.subarray(bs, bs + bl));
  var lm, ll, dm, dl;
  wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
  if (dtlen < ftlen) {
    lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
    var llm = hMap(lct, mlcb, 0);
    wbits(out, p, nlc - 257);
    wbits(out, p + 5, ndc - 1);
    wbits(out, p + 10, nlcc - 4);
    p += 14;
    for (var i2 = 0; i2 < nlcc; ++i2)
      wbits(out, p + 3 * i2, lct[clim[i2]]);
    p += 3 * nlcc;
    var lcts = [lclt, lcdt];
    for (var it = 0; it < 2; ++it) {
      var clct = lcts[it];
      for (var i2 = 0; i2 < clct.length; ++i2) {
        var len = clct[i2] & 31;
        wbits(out, p, llm[len]), p += lct[len];
        if (len > 15)
          wbits(out, p, clct[i2] >> 5 & 127), p += clct[i2] >> 12;
      }
    }
  } else {
    lm = flm, ll = flt, dm = fdm, dl = fdt;
  }
  for (var i2 = 0; i2 < li; ++i2) {
    var sym = syms[i2];
    if (sym > 255) {
      var len = sym >> 18 & 31;
      wbits16(out, p, lm[len + 257]), p += ll[len + 257];
      if (len > 7)
        wbits(out, p, sym >> 23 & 31), p += fleb[len];
      var dst = sym & 31;
      wbits16(out, p, dm[dst]), p += dl[dst];
      if (dst > 3)
        wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
    } else {
      wbits16(out, p, lm[sym]), p += ll[sym];
    }
  }
  wbits16(out, p, lm[256]);
  return p + ll[256];
};
var deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
var et = /* @__PURE__ */ new u8(0);
var dflt = function(dat, lvl, plvl, pre, post, st) {
  var s = st.z || dat.length;
  var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
  var w = o.subarray(pre, o.length - post);
  var lst = st.l;
  var pos = (st.r || 0) & 7;
  if (lvl) {
    if (pos)
      w[0] = st.r >> 3;
    var opt = deo[lvl - 1];
    var n = opt >> 13, c = opt & 8191;
    var msk_1 = (1 << plvl) - 1;
    var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
    var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
    var hsh = function(i3) {
      return (dat[i3] ^ dat[i3 + 1] << bs1_1 ^ dat[i3 + 2] << bs2_1) & msk_1;
    };
    var syms = new i32(25e3);
    var lf = new u16(288), df = new u16(32);
    var lc_1 = 0, eb = 0, i2 = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
    for (; i2 + 2 < s; ++i2) {
      var hv = hsh(i2);
      var imod = i2 & 32767, pimod = head[hv];
      prev[imod] = pimod;
      head[hv] = imod;
      if (wi <= i2) {
        var rem = s - i2;
        if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
          pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i2 - bs, pos);
          li = lc_1 = eb = 0, bs = i2;
          for (var j = 0; j < 286; ++j)
            lf[j] = 0;
          for (var j = 0; j < 30; ++j)
            df[j] = 0;
        }
        var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
        if (rem > 2 && hv == hsh(i2 - dif)) {
          var maxn = Math.min(n, rem) - 1;
          var maxd = Math.min(32767, i2);
          var ml = Math.min(258, rem);
          while (dif <= maxd && --ch_1 && imod != pimod) {
            if (dat[i2 + l] == dat[i2 + l - dif]) {
              var nl = 0;
              for (; nl < ml && dat[i2 + nl] == dat[i2 + nl - dif]; ++nl)
                ;
              if (nl > l) {
                l = nl, d = dif;
                if (nl > maxn)
                  break;
                var mmd = Math.min(dif, nl - 2);
                var md = 0;
                for (var j = 0; j < mmd; ++j) {
                  var ti = i2 - dif + j & 32767;
                  var pti = prev[ti];
                  var cd = ti - pti & 32767;
                  if (cd > md)
                    md = cd, pimod = ti;
                }
              }
            }
            imod = pimod, pimod = prev[imod];
            dif += imod - pimod & 32767;
          }
        }
        if (d) {
          syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
          var lin = revfl[l] & 31, din = revfd[d] & 31;
          eb += fleb[lin] + fdeb[din];
          ++lf[257 + lin];
          ++df[din];
          wi = i2 + l;
          ++lc_1;
        } else {
          syms[li++] = dat[i2];
          ++lf[dat[i2]];
        }
      }
    }
    for (i2 = Math.max(i2, wi); i2 < s; ++i2) {
      syms[li++] = dat[i2];
      ++lf[dat[i2]];
    }
    pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i2 - bs, pos);
    if (!lst) {
      st.r = pos & 7 | w[pos / 8 | 0] << 3;
      pos -= 7;
      st.h = head, st.p = prev, st.i = i2, st.w = wi;
    }
  } else {
    for (var i2 = st.w || 0; i2 < s + lst; i2 += 65535) {
      var e = i2 + 65535;
      if (e >= s) {
        w[pos / 8 | 0] = lst;
        e = s;
      }
      pos = wfblk(w, pos + 1, dat.subarray(i2, e));
    }
    st.i = s;
  }
  return slc(o, 0, pre + shft(pos) + post);
};
var crct = /* @__PURE__ */ (function() {
  var t = new Int32Array(256);
  for (var i2 = 0; i2 < 256; ++i2) {
    var c = i2, k = 9;
    while (--k)
      c = (c & 1 && -306674912) ^ c >>> 1;
    t[i2] = c;
  }
  return t;
})();
var crc = function() {
  var c = -1;
  return {
    p: function(d) {
      var cr = c;
      for (var i2 = 0; i2 < d.length; ++i2)
        cr = crct[cr & 255 ^ d[i2]] ^ cr >>> 8;
      c = cr;
    },
    d: function() {
      return ~c;
    }
  };
};
var dopt = function(dat, opt, pre, post, st) {
  if (!st) {
    st = { l: 1 };
    if (opt.dictionary) {
      var dict = opt.dictionary.subarray(-32768);
      var newDat = new u8(dict.length + dat.length);
      newDat.set(dict);
      newDat.set(dat, dict.length);
      dat = newDat;
      st.w = dict.length;
    }
  }
  return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
};
var mrg = function(a, b) {
  var o = {};
  for (var k in a)
    o[k] = a[k];
  for (var k in b)
    o[k] = b[k];
  return o;
};
var wbytes = function(d, b, v) {
  for (; v; ++b)
    d[b] = v, v >>>= 8;
};
function deflateSync(data, opts) {
  return dopt(data, opts || {}, 0, 0);
}
var fltn = function(d, p, t, o) {
  for (var k in d) {
    var val = d[k], n = p + k, op = o;
    if (Array.isArray(val))
      op = mrg(o, val[1]), val = val[0];
    if (ArrayBuffer.isView(val))
      t[n] = [val, op];
    else {
      t[n += "/"] = [new u8(0), op];
      fltn(val, n, t, o);
    }
  }
};
var te = typeof TextEncoder != "undefined" && /* @__PURE__ */ new TextEncoder();
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}
function strToU8(str2, latin1) {
  if (latin1) {
    var ar_1 = new u8(str2.length);
    for (var i2 = 0; i2 < str2.length; ++i2)
      ar_1[i2] = str2.charCodeAt(i2);
    return ar_1;
  }
  if (te)
    return te.encode(str2);
  var l = str2.length;
  var ar = new u8(str2.length + (str2.length >> 1));
  var ai = 0;
  var w = function(v) {
    ar[ai++] = v;
  };
  for (var i2 = 0; i2 < l; ++i2) {
    if (ai + 5 > ar.length) {
      var n = new u8(ai + 8 + (l - i2 << 1));
      n.set(ar);
      ar = n;
    }
    var c = str2.charCodeAt(i2);
    if (c < 128 || latin1)
      w(c);
    else if (c < 2048)
      w(192 | c >> 6), w(128 | c & 63);
    else if (c > 55295 && c < 57344)
      c = 65536 + (c & 1023 << 10) | str2.charCodeAt(++i2) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
    else
      w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
  }
  return slc(ar, 0, ai);
}
var exfl = function(ex) {
  var le = 0;
  if (ex) {
    for (var k in ex) {
      var l = ex[k].length;
      if (l > 65535)
        err(9);
      le += l + 4;
    }
  }
  return le;
};
var wzh = function(d, b, f, fn, u, c, ce, co) {
  var fl2 = fn.length, ex = f.extra, col = co && co.length;
  var exl = exfl(ex);
  wbytes(d, b, ce != null ? 33639248 : 67324752), b += 4;
  if (ce != null)
    d[b++] = 20, d[b++] = f.os;
  d[b] = 20, b += 2;
  d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
  d[b++] = f.compression & 255, d[b++] = f.compression >> 8;
  var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
  if (y < 0 || y > 119)
    err(10);
  wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
  if (c != -1) {
    wbytes(d, b, f.crc);
    wbytes(d, b + 4, c < 0 ? -c - 2 : c);
    wbytes(d, b + 8, f.size);
  }
  wbytes(d, b + 12, fl2);
  wbytes(d, b + 14, exl), b += 16;
  if (ce != null) {
    wbytes(d, b, col);
    wbytes(d, b + 6, f.attrs);
    wbytes(d, b + 10, ce), b += 14;
  }
  d.set(fn, b);
  b += fl2;
  if (exl) {
    for (var k in ex) {
      var exf = ex[k], l = exf.length;
      wbytes(d, b, +k);
      wbytes(d, b + 2, l);
      d.set(exf, b + 4), b += 4 + l;
    }
  }
  if (col)
    d.set(co, b), b += col;
  return b;
};
var wzf = function(o, b, c, d, e) {
  wbytes(o, b, 101010256);
  wbytes(o, b + 8, c);
  wbytes(o, b + 10, c);
  wbytes(o, b + 12, d);
  wbytes(o, b + 16, e);
};
function zipSync(data, opts) {
  if (!opts)
    opts = {};
  var r = {};
  var files = [];
  fltn(data, "", r, opts);
  var o = 0;
  var tot = 0;
  for (var fn in r) {
    var _a2 = r[fn], file = _a2[0], p = _a2[1];
    var compression = p.level == 0 ? 0 : 8;
    var f = strToU8(fn), s = f.length;
    var com = p.comment, m = com && strToU8(com), ms = m && m.length;
    var exl = exfl(p.extra);
    if (s > 65535)
      err(11);
    var d = compression ? deflateSync(file, p) : file, l = d.length;
    var c = crc();
    c.p(file);
    files.push(mrg(p, {
      size: file.length,
      crc: c.d(),
      c: d,
      f,
      m,
      u: s != fn.length || m && com.length != ms,
      o,
      compression
    }));
    o += 30 + s + exl + l;
    tot += 76 + 2 * (s + exl) + (ms || 0) + l;
  }
  var out = new u8(tot + 22), oe = o, cdl = tot - o;
  for (var i2 = 0; i2 < files.length; ++i2) {
    var f = files[i2];
    wzh(out, f.o, f, f.f, f.u, f.c.length);
    var badd = 30 + f.f.length + exfl(f.extra);
    out.set(f.c, f.o + badd);
    wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m), o += 16 + badd + (f.m ? f.m.length : 0);
  }
  wzf(out, o, files.length, cdl, oe);
  return out;
}

// src/lessonEngine/package.ts
var MAX_PACKAGE_BYTES = 3e8;
var MAX_PACKAGE_IMAGE_BYTES = 6e6;
var MAX_PACKAGE_FILES = 2002;
async function hash(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, "0")).join("");
}
function packageError(message, aiHint) {
  return new LessonSpecError([
    { code: "PACKAGE_INVALID", path: "", message, aiHint }
  ]);
}
var ASSET_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
async function createLessonPackage(spec, assets = /* @__PURE__ */ new Map()) {
  if (assets.size > MAX_PACKAGE_FILES - 2)
    throw packageError("\u30D1\u30C3\u30B1\u30FC\u30B8\u306E\u30D5\u30A1\u30A4\u30EB\u6570\u304C\u4E0A\u9650\u3092\u8D85\u3048\u3066\u3044\u307E\u3059\u3002");
  const files = {};
  const entries = [];
  const specBytes = strToU8(canonicalJson(spec));
  files["lesson-spec.json"] = specBytes;
  entries.push({
    path: "lesson-spec.json",
    bytes: specBytes.length,
    sha256: await hash(specBytes),
    role: "spec"
  });
  let total = specBytes.length;
  for (const [name, asset] of assets) {
    if (!ASSET_NAME.test(name))
      throw packageError(`\u753B\u50CF\u306E\u540D\u524D\u300C${name}\u300D\u306B\u4F7F\u3048\u306A\u3044\u6587\u5B57\u304C\u3042\u308A\u307E\u3059\u3002`);
    if (asset.bytes.length > MAX_PACKAGE_IMAGE_BYTES)
      throw packageError(`\u753B\u50CF\u300C${name}\u300D\u304C\u5927\u304D\u3059\u304E\u307E\u3059\uFF081\u679A6MB\u307E\u3067\uFF09\u3002`);
    total += asset.bytes.length;
    if (total > MAX_PACKAGE_BYTES)
      throw packageError("\u30D1\u30C3\u30B1\u30FC\u30B8\u5168\u4F53\u306E\u5BB9\u91CF\u4E0A\u9650\u3092\u8D85\u3048\u3066\u3044\u307E\u3059\u3002");
    const path = `assets/${name}`;
    files[path] = asset.bytes;
    entries.push({
      path,
      bytes: asset.bytes.length,
      sha256: await hash(asset.bytes),
      role: "image",
      ...asset.provenance ? { provenance: asset.provenance } : {}
    });
  }
  const manifest = {
    format: LESSON_FORMAT,
    version: 1,
    specVersion: LESSONSPEC_VERSION,
    generator: { engine: ENGINE_VERSION, hash: specSeed(spec) },
    files: entries
  };
  files["manifest.json"] = strToU8(JSON.stringify(manifest));
  return zipSync(files, { level: 0 });
}

// src/lessonEngine/index.ts
function importSpecText(text, assets = /* @__PURE__ */ new Map(), options = {}) {
  const { value, warnings } = parseSpecText(text);
  return importSpecValue(value, assets, { ...options, warnings });
}
function importSpecValue(value, assets = /* @__PURE__ */ new Map(), options = {}) {
  const validation = validateSpec(value, {
    assets: new Set(assets.keys()),
    missingImageIsError: options.missingImageIsError ?? false
  });
  const warnings = [...options.warnings ?? [], ...validation.warnings];
  if (validation.errors.length)
    throw new LessonSpecError(validation.errors);
  const { deck, report } = buildLesson(
    value,
    assets,
    options
  );
  return {
    deck,
    report: { ...report, warnings: [...warnings, ...report.warnings] },
    warnings: [...warnings, ...report.warnings]
  };
}

// tools/lessonspec/cli.ts
var BUILD_HASH = true ? "d5882de589db" : "dev";
function loadAssets(spec, specDir) {
  const assets = /* @__PURE__ */ new Map();
  const slides = Array.isArray(spec?.slides) ? spec.slides : [];
  for (const slide of slides) {
    const blocks = Array.isArray(slide?.blocks) ? slide.blocks : [];
    for (const block of blocks) {
      if (!block || block.type !== "image") continue;
      const name = block.src ?? block.path;
      if (!name || assets.has(name)) continue;
      try {
        assets.set(name, {
          bytes: new Uint8Array(readFileSync(resolve(specDir, name)))
        });
      } catch {
      }
    }
  }
  return assets;
}
function readSpec(path) {
  const abs = resolve(path);
  return { text: readFileSync(abs, "utf8"), dir: dirname(abs) };
}
async function main(argv) {
  const [command, specPath, outPath] = argv;
  console.log(`lessonspec engine ${ENGINE_VERSION} (build ${BUILD_HASH})`);
  if (!command || !specPath || command !== "check" && !outPath) {
    console.error(
      "usage: lessonspec.mjs check <spec.json> | build <spec.json> <out.json> | pack <spec.json> <out.zip>"
    );
    return 2;
  }
  const { text, dir } = readSpec(specPath);
  try {
    const { value } = parseSpecText(text);
    const spec = value;
    const assets = loadAssets(spec, dir);
    if (command === "pack") {
      importSpecValue(spec, assets);
      const zip = await createLessonPackage(
        spec,
        new Map(
          [...assets].map(([name, a]) => [
            name.split("/").pop(),
            { bytes: a.bytes }
          ])
        )
      );
      writeFileSync(resolve(outPath), zip);
      console.log(`WROTE: ${outPath}`);
      return 0;
    }
    const { deck, report } = importSpecValue(spec, assets);
    console.log(
      JSON.stringify(
        {
          title: spec.title,
          slides: report.slides.length,
          fields: report.fields.length,
          images: report.images,
          frames: report.frames,
          warnings: report.warnings,
          seed: report.seed
        },
        null,
        2
      )
    );
    if (command === "build") {
      writeFileSync(resolve(outPath), serializeDeck(deck));
      console.log(`WROTE: ${outPath}`);
    }
    return 0;
  } catch (error) {
    if (error instanceof LessonSpecError) {
      console.error(teacherErrorLines(error.errors).join("\n"));
      console.error("\n--- AI\u3078\u306E\u4FEE\u6B63\u4F9D\u983C ---\n");
      console.error(buildFixRequest(error.errors));
      return 1;
    }
    throw error;
  }
}
var invoked = process.argv[1] ?? "";
if (/lessonspec\.(mjs|ts)$/.test(invoked) || invoked.endsWith("cli.ts")) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(error);
      process.exit(1);
    }
  );
}
export {
  BUILD_HASH,
  ENGINE_VERSION,
  createLessonPackage,
  importSpecText,
  importSpecValue,
  serializeDeck
};
