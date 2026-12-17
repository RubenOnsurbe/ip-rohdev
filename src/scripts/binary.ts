/** Pinta la vista binaria (BinaryView.astro) con textContent y spans. */
import { byId } from './dom';

export interface BinaryRow {
	label: string;
	/** Entero sin signo de 32 bits. */
	value: number;
}

export function renderBinary(id: string, rows: BinaryRow[], prefix: number | null): void {
	const container = byId(id);
	const text = byId(`${id}-text`);
	if (!container) return;
	container.replaceChildren();
	if (prefix === null) {
		if (text) text.textContent = '';
		return;
	}

	for (const row of rows) {
		const line = document.createElement('div');
		line.className = 'bin-row';
		const label = document.createElement('span');
		label.className = 'bin-label';
		label.textContent = row.label;
		const bitsEl = document.createElement('span');
		const bits = (row.value >>> 0).toString(2).padStart(32, '0');

		// Agrupa bits consecutivos del mismo tipo en un solo span.
		let run = '';
		let runIsNet = prefix > 0;
		const flush = () => {
			if (!run) return;
			const span = document.createElement('span');
			span.className = runIsNet ? 'bit-net' : 'bit-host';
			span.textContent = run;
			bitsEl.append(span);
			run = '';
		};
		for (let i = 0; i < 32; i += 1) {
			if (i === prefix && i > 0 && i < 32) {
				flush();
				const sep = document.createElement('span');
				sep.className = 'bit-sep';
				bitsEl.append(sep);
			} else if (i > 0 && i % 8 === 0) {
				flush();
				const dot = document.createElement('span');
				dot.className = 'bit-dot';
				dot.textContent = '.';
				bitsEl.append(dot);
			}
			const isNet = i < prefix;
			if (isNet !== runIsNet) {
				flush();
				runIsNet = isNet;
			}
			run += bits[i];
		}
		flush();
		line.append(label, bitsEl);
		container.append(line);
	}

	if (text) {
		text.textContent = `Vista binaria: ${prefix} bits de red y ${32 - prefix} bits de host.`;
	}
}
