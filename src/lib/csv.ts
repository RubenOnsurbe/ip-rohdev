/**
 * Exportación de tablas: CSV, texto y Markdown.
 * Los nombres de subred los escribe el usuario: en CSV se neutraliza la inyección de fórmulas.
 */

/** Separador «;»: es el que espera Excel con configuración regional española. */
export const CSV_SEPARATOR = ';';

/**
 * Escapa una celda: si empieza por =, +, -, @ (o tabulador / retorno, que Excel también
 * interpreta) lleva un apóstrofo delante; si contiene separador, comillas o saltos de línea,
 * va entre comillas con las comillas dobladas.
 */
export function escapeCsvCell(value: string): string {
	let cell = value;
	if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`;
	if (/[";\r\n,]/.test(cell)) cell = `"${cell.replace(/"/g, '""')}"`;
	return cell;
}

export function toCsv(headers: string[], rows: string[][]): string {
	return [headers, ...rows].map((r) => r.map(escapeCsvCell).join(CSV_SEPARATOR)).join('\r\n') + '\r\n';
}

/** Texto con columnas separadas por tabuladores (se pega bien en hojas de cálculo). */
export function toPlainText(headers: string[], rows: string[][]): string {
	const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ');
	return [headers, ...rows].map((r) => r.map(clean).join('\t')).join('\n');
}

/** Tabla Markdown. */
export function toMarkdown(headers: string[], rows: string[][]): string {
	const clean = (s: string) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');
	const line = (r: string[]) => `| ${r.map(clean).join(' | ')} |`;
	return [line(headers), `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map(line)].join('\n');
}
