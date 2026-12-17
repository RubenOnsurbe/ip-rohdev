/** Resumir rutas: ruta resumida, prefijos mínimos exactos y aviso de direcciones de más. */
import { formatNet } from '../lib/net';
import { parseNetworkList } from '../lib/parse';
import { MAX_NETWORKS, summarize } from '../lib/summarize';
import { byId, debounce, formatNumber, onClearAll, setFieldError, setValue } from './dom';

const input = byId<HTMLTextAreaElement>('sum-input');
const error = byId('sum-error');
const signal = byId('sum-signal');
const warning = byId('sum-warning');

const showError = debounce((message: string | null) => {
	if (input) setFieldError(input, error, message);
}, 400);

function clear(signalText: string): void {
	['sum-r-supernet', 'sum-r-count', 'sum-r-covered', 'sum-exact'].forEach((id) => setValue(id, null));
	if (warning) warning.hidden = true;
	if (signal) signal.textContent = signalText;
}

function update(): void {
	if (!input) return;
	const parsed = parseNetworkList(input.value, MAX_NETWORKS);
	if (!parsed.ok) {
		showError(parsed.error);
		clear('ENTRADA · NO VÁLIDA');
		return;
	}
	if (parsed.value.length === 0) {
		showError(null);
		clear('ESPERANDO · REDES');
		return;
	}
	const r = summarize(parsed.value);
	if (!r.ok) {
		showError(r.error);
		clear('ENTRADA · NO VÁLIDA');
		return;
	}
	showError(null);
	const s = r.value;
	setValue('sum-r-supernet', formatNet(s.supernet));
	setValue('sum-r-count', formatNumber(parsed.value.length));
	setValue('sum-r-covered', formatNumber(s.covered));
	setValue('sum-exact', s.exact.map(formatNet).join('\n'));
	if (warning) {
		warning.hidden = s.extra === 0n;
		warning.textContent =
			s.extra === 0n
				? ''
				: `La ruta resumida ${formatNet(s.supernet)} incluye ${formatNumber(s.extra)} direcciones que no estaban en tu lista. Si no son tuyas, anuncia los prefijos mínimos en su lugar.`;
	}
	if (signal) signal.textContent = s.extra === 0n ? 'RESUMEN · EXACTO' : 'RESUMEN · CON DIRECCIONES DE MÁS';
}

if (input) {
	input.addEventListener('input', update);
	onClearAll(() => {
		input.value = '';
		update();
	});
	update();
}
