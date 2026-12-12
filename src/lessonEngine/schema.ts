/**
 * JSON Schema for LessonSpec, assembled from the same constants the
 * validator uses (BLOCK_TYPES, FIELD_KINDS) so the published schema
 * cannot drift from the code. The schema is the contract handed to
 * external AIs together with the authoring guide.
 */
import { BLOCK_TYPES, LESSONSPEC_FORMAT, LESSONSPEC_VERSION } from "./types";
import { FIELD_KINDS } from "./validate";

export const lessonSpecSchema = {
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
              height: { type: "number" },
            },
          },
        },
      },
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
            maxItems: 2,
          },
          notes: { type: "string" },
          background: { type: "string" },
          blocks: {
            type: "array",
            items: {
              type: "object",
              required: ["type"],
              properties: {
                type: { enum: [...BLOCK_TYPES] },
              },
            },
          },
        },
      },
    },
  },
} as const;
