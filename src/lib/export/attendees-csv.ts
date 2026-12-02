import type { AttendeeRegistration, TicketTypeOccupancy } from "../models";
import { eventDay, formatEventDate } from "../dates";

function csvField(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

export function attendeesCsv(registrations: AttendeeRegistration[], ticketTypes: TicketTypeOccupancy[]): string {
  const names = new Map(ticketTypes.map((type) => [type.id, type.name]));
  const rows = [
    ["nombre", "email", "tipo de entrada", "código de ticket", "fecha de compra", "estado del ticket"],
    ...registrations.map((registration) => [
      registration.attendeeName, registration.email, names.get(registration.ticketTypeId) ?? "Entrada eliminada",
      registration.ticketCode, formatEventDate(registration.createdAt), registration.ticketStatus === "used" ? "Usado" : "Válido",
    ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}

export function attendeesFilename(title: string, now = new Date()): string {
  const slug = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "evento";
  return `asistentes-${slug}-${eventDay(now.toISOString())}.csv`;
}
