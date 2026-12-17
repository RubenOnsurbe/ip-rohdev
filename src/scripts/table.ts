/** Tablas y exportaciones: todo con textContent; el CSV se genera aquí y se descarga como Blob. */
import { toCsv } from '../lib/csv';

/** Pinta filas en un tbody: la primera celda como <th scope="row">. */
export function renderRows(tbody: HTMLElement, rows: string[][]): void {
	const fragment = document.createDocumentFragment();
	for (const row of rows) {
		const tr = document.createElement('tr');
		row.forEach((value, i) => {
			const cell = document.createElement(i === 0 ? 'th' : 'td');
			if (i === 0) cell.setAttribute('scope', 'row');
			cell.textContent = value;
			tr.append(cell);
		});
		fragment.append(tr);
	}
	tbody.replaceChildren(fragment);
}

/** Descarga un CSV generado en el navegador (con BOM para que Excel lea bien los acentos). */
export function downloadCsv(filename: string, headers: string[], rows: string[][]): void {
	const blob = new Blob(['﻿' + toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.append(a);
	a.click();
	a.remove();
	window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
