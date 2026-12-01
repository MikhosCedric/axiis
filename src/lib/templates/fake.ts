import { templatePayloadSchema, type Template, type TemplateId, type TemplateSummary } from "@/domain/template";
import { TemplatesMissingError, type TemplatesRepo } from "./repo";

/**
 * In-memory TemplatesRepo for tests, dev harnesses and the browser-test account. `missing` acts as a database
 * without migration 0019: the list reads null and every other call throws.
 */
export function fakeTemplatesRepo({ missing = false }: { missing?: boolean } = {}) {
  let seq = 0;
  const rows: Template[] = [];
  const summary = ({ id, name, kind }: Template): TemplateSummary => ({ id, name, kind });
  const there = () => {
    if (missing) throw new TemplatesMissingError("templates table is missing");
  };

  const repo: TemplatesRepo = {
    async list() {
      if (missing) return null;
      return [...rows].sort((a, b) => a.name.localeCompare(b.name)).map(summary);
    },
    async get(id) {
      there();
      const row = rows.find((r) => r.id === id);
      // Parsed on the way out, as the database's rows are.
      return row ? { ...row, payload: templatePayloadSchema.parse(row.payload) } : null;
    },
    async create({ name, kind, payload }) {
      there();
      const at = new Date();
      const row: Template = {
        id: `00000000-0000-4000-b000-${String(++seq).padStart(12, "0")}` as TemplateId,
        name,
        kind,
        payload: structuredClone(payload),
        createdAt: at,
        updatedAt: at,
      };
      rows.push(row);
      return summary(row);
    },
    async rename(id, name) {
      there();
      const row = rows.find((r) => r.id === id);
      if (!row) throw new Error(`template ${id} not found`);
      row.name = name;
      row.updatedAt = new Date();
      return summary(row);
    },
    async remove(id) {
      there();
      const at = rows.findIndex((r) => r.id === id);
      if (at >= 0) rows.splice(at, 1);
    },
  };
  return { repo, rows };
}
