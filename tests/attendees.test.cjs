/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const Module = require("node:module");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
};

const { attendeesCsv, attendeesFilename } = require("../src/lib/export/attendees-csv.ts");
const types = [{ id: "type", name: "General", capacity: 10, registered: 1 }];
const attendee = { id: "1", attendeeName: 'Ana "La Jefa" Pérez, Jr.\nInvitada', email: "ana@example.com", ticketTypeId: "type", createdAt: "2026-11-24T12:00:00Z", ticketCode: "ABC", ticketStatus: "valid" };

test("CSV escapes quotes, commas and newlines and includes a UTF-8 BOM", () => {
  const csv = attendeesCsv([attendee], types);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /"Ana ""La Jefa"" Pérez, Jr\.\nInvitada"/);
  assert.match(csv, /"ABC"/);
});

test("empty CSV contains only the header and the filename uses the event slug", () => {
  assert.equal(attendeesCsv([], types).split("\r\n").length, 2);
  assert.equal(attendeesFilename("Fiesta de Bogotá", new Date("2026-11-24T12:00:00Z")), "asistentes-fiesta-de-bogota-2026-11-24.csv");
});

test("dashboard requests only active tickets and never loads another owner's attendees", async () => {
  const filters = [];
  const calls = [];
  const rows = [
    { id: "1", attendee_name: "Ana", email: "ana@example.com", ticket_type_id: "type", created_at: "2026-11-24T12:00:00Z", tickets: { code: "active", status: "valid" } },
    { id: "2", attendee_name: "Cancelled", email: "cancelled@example.com", ticket_type_id: "type", created_at: "2026-11-24T12:00:00Z", tickets: { code: "revoked", status: "revoked" } },
  ];
  const client = { from(table) {
    calls.push(table);
    const query = {
      select() { return this; }, eq(column, value) { filters.push([column, value]); return this; },
      in(column, value) { filters.push([column, value]); return this; }, order() { return this; },
      async maybeSingle() { return { data: filters.some(([key, value]) => key === "organizer_id" && value === "owner") ? { id: "event", title: "Fiesta", starts_at: "2026-11-24", venue: "Bogotá", status: "publicado", capacity: 10 } : null, error: null }; },
      async range() { const allowed = filters.find(([key]) => key === "tickets.status")?.[1]; return { data: rows.filter((row) => allowed?.includes(row.tickets.status)), error: null }; },
      then(resolve) { resolve({ data: [{ id: "type", name: "General", capacity: 10 }], error: null }); },
    };
    return query;
  } };
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === "./client" && parent.filename.endsWith("dashboard.ts")) return { supabase: client };
    return originalLoad.call(this, request, parent, isMain);
  };
  let loadDashboard;
  try { ({ loadDashboard } = require("../src/lib/supabase/dashboard.ts")); } finally { Module._load = originalLoad; }
  const owner = await loadDashboard("owner", "event");
  assert.deepEqual(owner.registrations.map((row) => row.ticketCode), ["active"]);
  assert.equal(owner.ticketTypes[0].registered, 1);
  assert.doesNotMatch(attendeesCsv(owner.registrations, owner.ticketTypes), /revoked|Cancelled/);
  filters.length = 0;
  calls.length = 0;
  const other = await loadDashboard("other", "event");
  assert.equal(other.event, null);
  assert.deepEqual(calls, ["events"]);
});
