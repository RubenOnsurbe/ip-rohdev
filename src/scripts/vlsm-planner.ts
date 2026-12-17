/** Dividir una red (VLSM o subredes iguales), con exportación a CSV, texto y Markdown. */
import { toMarkdown, toPlainText } from '../lib/csv';
import { formatIpv4 } from '../lib/ipv4';
import { parseIpv4Cidr } from '../lib/parse';
import {
	MAX_EXPORT_ROWS,
	MAX_TABLE_ROWS,
	parseNeeds,
	planVlsm,
	splitEqual,
	type SubnetRow,
} from '../lib/vlsm';
import { byId, copyWithFeedback, debounce, formatNumber, onClearAll, setFieldError } from './dom';
import { downloadCsv, renderRows } from './table';

const HEADERS = ['Nombre', 'Red', 'Máscara', 'Rango utilizable', 'Broadcast', 'Hosts disponibles', 'Hosts pedidos', 'Hosts que sobran'];

const networkInput = byId<HTMLInputElement>('vlsm-network');
const needsInput = byId<HTMLTextAreaElement>('vlsm-needs');
const countInput = byId<HTMLInputElement>('vlsm-count');
const networkError = byId('vlsm-network-error');
const needsError = byId('vlsm-needs-error');
const countError = byId('vlsm-count-error');
const needsBox = byId('vlsm-needs-box');
const equalBox = byId('vlsm-equal-box');
const signal = byId('vlsm-signal');
const summary = byId('vlsm-summary');
const warning = byId('vlsm-warning');
const tableWrap = byId('vlsm-table-wrap');
const tbody = byId('vlsm-tbody');
const csvButton = byId<HTMLButtonElement>('vlsm-csv');
const textButton = byId<HTMLButtonElement>('vlsm-copy-text');
const mdButton = byId<HTMLButtonElement>('vlsm-copy-md');
const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-vlsm-mode]'));

let mode: 'needs' | 'equal' = 'needs';
/** Filas pintadas (o exportables, si son demasiadas para pintarlas). */
let rows: string[][] = [];
/** Exportación grande de subredes iguales: se genera al pulsar. */
let lazyExport: (() => string[][]) | null = null;

const toCells = (r: SubnetRow): string[] => [
	r.name,
	`${formatIpv4(r.network)}/${r.prefix}`,
	formatIpv4(r.mask),
	`${formatIpv4(r.firstUsable)} – ${formatIpv4(r.lastUsable)}`,
	r.prefix >= 31 ? '—' : formatIpv4(r.broadcast),
	String(r.available),
	r.requested === null ? '—' : String(r.requested),
	r.spare === null ? '—' : String(r.spare),
];

/** Error de campo con retraso, uno por campo para que no se anulen entre sí. */
const delayed = new Map<HTMLElement, (el: HTMLElement | null, message: string | null) => void>();
function delayedError(input: HTMLElement, el: HTMLElement | null, message: string | null): void {
	let fn = delayed.get(input);
	if (!fn) {
		fn = debounce((target: HTMLElement | null, text: string | null) => setFieldError(input, target, text), 400);
		delayed.set(input, fn);
	}
	fn(el, message);
}

function setExportEnabled(enabled: boolean, tableToo = enabled): void {
	if (csvButton) csvButton.disabled = !enabled;
	if (textButton) textButton.disabled = !tableToo;
	if (mdButton) mdButton.disabled = !tableToo;
}

function showWarning(message: string | null): void {
	if (!warning) return;
	warning.hidden = !message;
	warning.textContent = message ?? '';
}

function fail(signalText: string): void {
	rows = [];
	lazyExport = null;
	if (tbody) tbody.replaceChildren();
	if (tableWrap) tableWrap.hidden = true;
	if (signal) signal.textContent = signalText;
	if (summary) summary.textContent = '';
	showWarning(null);
	setExportEnabled(false);
}

function update(): void {
	if (!networkInput || !needsInput || !countInput || !tbody || !tableWrap) return;
	if (mode === 'needs') delayedError(countInput, countError, null);
	else delayedError(needsInput, needsError, null);

	if (networkInput.value.trim() === '') {
		delayedError(networkInput, networkError, null);
		fail('ESPERANDO · RED');
		return;
	}
	const base = parseIpv4Cidr(networkInput.value);
	if (!base.ok) {
		delayedError(networkInput, networkError, base.error);
		fail('ENTRADA · NO VÁLIDA');
		return;
	}
	delayedError(networkInput, networkError, null);
	const { address, prefix } = base.value;
	const size = 2 ** (32 - prefix);
	const network = address - (address % size);
	const baseText = `${formatIpv4(network)}/${prefix}`;

	if (mode === 'needs') {
		const needs = parseNeeds(needsInput.value);
		if (!needs.ok) {
			delayedError(needsInput, needsError, needs.error);
			fail('ENTRADA · NO VÁLIDA');
			return;
		}
		delayedError(needsInput, needsError, null);
		const plan = planVlsm(network, prefix, needs.value);
		rows = plan.rows.map(toCells);
		lazyExport = null;
		renderRows(tbody, rows);
		tableWrap.hidden = rows.length === 0;
		const used = plan.rows.reduce((sum, r) => sum + 2 ** (32 - r.prefix), 0);
		if (summary) {
			summary.textContent = `${baseText}: ${plan.rows.length} de ${needs.value.length} subredes asignadas. Ocupan ${formatNumber(used)} de ${formatNumber(plan.available)} direcciones.`;
		}
		if (plan.unplaced.length > 0) {
			const missing = plan.needed - plan.available;
			const names = plan.unplaced.map((n) => n.name).join(', ');
			const hint = plan.minPrefix === null ? '' : ` Necesitas como mínimo una /${plan.minPrefix}.`;
			showWarning(
				missing > 0
					? `No cabe todo: hacen falta ${formatNumber(plan.needed)} direcciones y la /${prefix} tiene ${formatNumber(plan.available)}. Faltan ${formatNumber(missing)}. Sin sitio: ${names}.${hint}`
					: `No cabe todo por la alineación de los bloques. Sin sitio: ${names}.${hint}`,
			);
			if (signal) signal.textContent = 'PLAN · NO CABE';
		} else {
			showWarning(null);
			if (signal) signal.textContent = 'PLAN · CABE';
		}
		setExportEnabled(rows.length > 0);
		return;
	}

	// Subredes iguales.
	const countText = countInput.value.trim();
	const count = Number(countText);
	if (!/^\d+$/.test(countText) || count < 1) {
		delayedError(countInput, countError, 'Escribe un número entero mayor que 0.');
		fail('ENTRADA · NO VÁLIDA');
		return;
	}
	const split = splitEqual(network, prefix, count, MAX_TABLE_ROWS);
	if (!split.ok) {
		delayedError(countInput, countError, split.error);
		fail('PLAN · NO CABE');
		return;
	}
	delayedError(countInput, countError, null);
	const { newPrefix, capacity } = split.value;
	const each = split.value.rows[0]?.available ?? 0;
	if (summary) {
		const free = capacity - count;
		summary.textContent =
			`${baseText} en ${formatNumber(count)} subredes /${newPrefix} de ${formatNumber(each)} hosts cada una.` +
			(free > 0 ? ` Con /${newPrefix} caben ${formatNumber(capacity)}: quedan ${formatNumber(free)} libres.` : '');
	}
	if (signal) signal.textContent = 'PLAN · CABE';

	if (count > MAX_TABLE_ROWS) {
		rows = [];
		renderRows(tbody, []);
		tableWrap.hidden = true;
		if (count > MAX_EXPORT_ROWS) {
			lazyExport = null;
			showWarning(`Son ${formatNumber(count)} subredes: demasiadas para mostrarlas o exportarlas (máximo ${formatNumber(MAX_EXPORT_ROWS)}).`);
			setExportEnabled(false);
		} else {
			lazyExport = () => {
				const r = splitEqual(network, prefix, count, MAX_EXPORT_ROWS);
				return r.ok ? r.value.rows.map(toCells) : [];
			};
			showWarning(`Son ${formatNumber(count)} subredes: demasiadas para mostrarlas aquí. Descarga el CSV para verlas todas.`);
			setExportEnabled(true, false);
		}
		return;
	}
	showWarning(null);
	rows = split.value.rows.map(toCells);
	lazyExport = null;
	renderRows(tbody, rows);
	tableWrap.hidden = false;
	setExportEnabled(true);
}

function setMode(next: 'needs' | 'equal'): void {
	mode = next;
	modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vlsmMode === next)));
	if (needsBox) needsBox.hidden = next !== 'needs';
	if (equalBox) equalBox.hidden = next !== 'equal';
	update();
}

if (networkInput && needsInput && countInput) {
	[networkInput, needsInput, countInput].forEach((el) => el.addEventListener('input', update));
	modeButtons.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.vlsmMode === 'equal' ? 'equal' : 'needs')));

	csvButton?.addEventListener('click', () => {
		const data = lazyExport ? lazyExport() : rows;
		if (data.length) downloadCsv('subredes.csv', HEADERS, data);
	});
	textButton?.addEventListener('click', () => {
		if (rows.length && textButton) void copyWithFeedback(textButton, toPlainText(HEADERS, rows));
	});
	mdButton?.addEventListener('click', () => {
		if (rows.length && mdButton) void copyWithFeedback(mdButton, toMarkdown(HEADERS, rows));
	});

	onClearAll(() => {
		networkInput.value = '';
		needsInput.value = '';
		countInput.value = '';
		update();
	});
	update();
}
