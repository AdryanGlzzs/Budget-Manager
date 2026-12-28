import type { TransactionProps } from "../components/TransactionModal";

export interface CsvTransactionImportRow extends Omit<TransactionProps, "id"> {
  id?: never;
  importKey?: string;
}

export interface CsvTransactionImportError {
  row: number;
  message: string;
}

export interface CsvTransactionImportResult {
  transactions: CsvTransactionImportRow[];
  errors: CsvTransactionImportError[];
}

export type CsvDateFormat = "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";

const HEADER_ALIASES: Record<string, string[]> = {
  name: ["name", "transaction", "description", "nome", "transacao", "descricao", "transaccion", "descripcion"],
  category: ["category", "categoria"],
  date: ["date", "date time", "datetime", "data", "data e hora", "fecha", "fecha y hora"],
  amount: ["amount", "value", "valor", "monto", "importe"],
  type: ["type", "tipo"],
  status: ["status", "estado"],
};

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");

function parseRecords(content: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];

    if (character === '"') {
      if (quoted && content[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && content[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error("unclosedQuote");
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

function getHeaderMap(headers: string[]) {
  const map = new Map<string, number>();
  headers.forEach((header, index) => {
    const normalized = normalize(header);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(normalized)) map.set(field, index);
    }
  });
  return map;
}

function parseDate(value: string, dateFormat: CsvDateFormat): string | null {
  const trimmed = value.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  let year: number;
  let month: number;
  let day: number;

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    const match = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (!match) return null;

    const first = Number(match[1]);
    const second = Number(match[2]);
    year = Number(match[3]);
    if (dateFormat === "YYYY-MM-DD") return null;
    if (dateFormat === "MM/DD/YYYY" || (first <= 12 && second > 12)) {
      month = first;
      day = second;
    } else {
      day = first;
      month = second;
    }
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

function parseAmount(value: string): { amount: number; sign: number } | null {
  const trimmed = value.trim();
  const signMatch = trimmed.match(/^[\s(]*([+-])/);
  const isNegative = signMatch?.[1] === "-" || /^\s*\(/.test(trimmed);
  let numeric = trimmed.replace(/[^\d.,]/g, "");
  if (!numeric) return null;

  const lastComma = numeric.lastIndexOf(",");
  const lastDot = numeric.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    const decimalSeparator = lastComma > lastDot ? "," : ".";
    const thousandsSeparator = decimalSeparator === "," ? "." : ",";
    numeric = numeric.split(thousandsSeparator).join("");
    if (decimalSeparator === ",") numeric = numeric.replace(",", ".");
  } else if (lastComma !== -1 || lastDot !== -1) {
    const separator = lastComma !== -1 ? "," : ".";
    const lastSeparator = numeric.lastIndexOf(separator);
    const decimals = numeric.length - lastSeparator - 1;
    const groups = numeric.split(separator);
    const isThousandsGrouping =
      groups.length > 1 &&
      groups.slice(1).every((group) => group.length === 3);
    if (!isThousandsGrouping && decimals > 0 && decimals <= 2) {
      numeric = numeric.slice(0, lastSeparator).split(separator).join("") + "." + numeric.slice(lastSeparator + 1);
    } else {
      numeric = numeric.split(separator).join("");
    }
  }

  const amount = Number(numeric);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, sign: isNegative ? -1 : 1 };
}

function parseType(value: string): "expense" | "revenue" | null {
  const normalized = normalize(value);
  if (["revenue", "income", "ingreso", "ingresos", "receita"].includes(normalized)) return "revenue";
  if (["expense", "expenses", "gasto", "gastos", "despesa", "despesas"].includes(normalized)) return "expense";
  return null;
}

function parseStatus(value: string): boolean | null {
  const normalized = normalize(value);
  if (!normalized) return true;
  if (["true", "1", "completed", "complete", "concluido", "concluida", "completado", "completada", "paid", "pagado", "pagada"].includes(normalized)) return true;
  if (["false", "0", "pending", "pendiente", "pendente"].includes(normalized)) return false;
  return null;
}

export function parseTransactionsCsv(
  content: string,
  dateFormat: CsvDateFormat = "DD/MM/YYYY",
): CsvTransactionImportResult {
  const cleanedContent = content.replace(/^\uFEFF/, "");
  let bestRows: string[][] = [];
  let bestHeaderMap = new Map<string, number>();

  for (const delimiter of [",", ";", "\t"]) {
    try {
      const rows = parseRecords(cleanedContent, delimiter);
      const headerMap = getHeaderMap(rows[0] ?? []);
      if (headerMap.size > bestHeaderMap.size) {
        bestRows = rows;
        bestHeaderMap = headerMap;
      }
    } catch (error) {
      if (error instanceof Error && error.message !== "unclosedQuote") throw error;
    }
  }

  const requiredFields = ["name", "category", "date", "amount"];
  if (requiredFields.some((field) => !bestHeaderMap.has(field))) {
    return { transactions: [], errors: [{ row: 1, message: "invalidHeaders" }] };
  }

  const transactions: CsvTransactionImportRow[] = [];
  const errors: CsvTransactionImportError[] = [];
  const getValue = (row: string[], field: string) => {
    const index = bestHeaderMap.get(field);
    return index === undefined ? "" : (row[index] ?? "").trim();
  };

  for (let index = 1; index < bestRows.length; index += 1) {
    const row = bestRows[index];
    const name = getValue(row, "name");
    const category = getValue(row, "category");
    const date = parseDate(getValue(row, "date"), dateFormat);
    const parsedAmount = parseAmount(getValue(row, "amount"));
    const typeValue = getValue(row, "type");
    const type = typeValue ? parseType(typeValue) : parsedAmount?.sign === 1 ? "revenue" : "expense";
    const statusValue = getValue(row, "status");
    const status = parseStatus(statusValue);

    const invalidFields: string[] = [];
    if (!name) invalidFields.push("name");
    if (!category) invalidFields.push("category");
    if (!date) invalidFields.push("date");
    if (!parsedAmount) invalidFields.push("amount");
    if (!type) invalidFields.push("type");
    if (status === null) invalidFields.push("status");

    if (invalidFields.length > 0 || !date || !parsedAmount || !type || status === null) {
      errors.push({ row: index + 1, message: invalidFields.join(",") });
      continue;
    }

    transactions.push({
      name,
      category,
      date,
      amount: parsedAmount.amount,
      color: type === "revenue" ? "#22C55E" : "#EF4444",
      type,
      status,
    });
  }

  return { transactions, errors };
}
