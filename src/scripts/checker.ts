/** Comprobaciones: IP dentro de una red, solapes y rango a CIDR. */
import { formatAddress, formatNet, netContains, netEnd } from '../lib/net';
import { parseAddress, parseNetwork, parseNetworkList } from '../lib/parse';
import { findOverlaps, MAX_NETWORKS, rangeToCidrList } from '../lib/summarize';
import { byId, debounce, formatNumber, onClearAll, setFieldError, setValue } from './dom';

const STATE_OK = 'text-green-400';
const STATE_BAD = 'text-accent';

function setState(el: HTMLElement | null, text: string, state: 'ok' | 'bad' | null): void {
	if (!el) return;
	el.textContent = text;
	el.classList.toggle(STATE_OK, state === 'ok');
	el.classList.toggle(STATE_BAD, state === 'bad');
}

/** Error de campo con retraso, independiente por campo. */
function fieldError(input: HTMLElement | null, errorId: string) {
	const el = byId(errorId);
	return debounce((message: string | null) => {
		if (input) setFieldError(input, el, message);
	}, 400);
}

// --- ¿IP en red? ---
const ipInput = byId<HTMLInputElement>('chk-ip');
const netInput = byId<HTMLInputElement>('chk-net');
const inResult = byId('chk-in-result');
const inDetail = byId('chk-in-detail');
const ipError = fieldError(ipInput, 'chk-ip-error');
const netError = fieldError(netInput, 'chk-net-error');

function updateInclusion(): void {
	if (!ipInput || !netInput) return;
	const ip = ipInput.value.trim() ? parseAddress(ipInput.value) : null;
	const net = netInput.value.trim() ? parseNetwork(netInput.value) : null;
	ipError(ip && !ip.ok ? ip.error : null);
	netError(net && !net.ok ? net.error : null);
	if (!ip?.ok || !net?.ok) {
		setState(inResult, '—', null);
		if (inDetail) inDetail.textContent = '';
		return;
	}
	const n = net.value;
	if (ip.value.version !== n.version) {
		setState(inResult, 'NO · FUERA', 'bad');
		if (inDetail) inDetail.textContent = `La IP es IPv${ip.value.version} y la red es IPv${n.version}: no se pueden comparar.`;
		return;
	}
	const inside = netContains(n, { version: n.version, start: ip.value.value, prefix: n.version === 4 ? 32 : 128 });
	setState(inResult, inside ? 'SÍ · DENTRO' : 'NO · FUERA', inside ? 'ok' : 'bad');
	if (inDetail) {
		const range = `${formatAddress(n.version, n.start)} – ${formatAddress(n.version, netEnd(n))}`;
		inDetail.textContent = `${formatAddress(ip.value.version, ip.value.value)} ${inside ? 'está dentro de' : 'está fuera de'} ${formatNet(n)} (${range}).`;
	}
}

// --- Rango a CIDR ---
const fromInput = byId<HTMLInputElement>('chk-from');
const toInput = byId<HTMLInputElement>('chk-to');
const rangeSignal = byId('chk-range-signal');
const fromError = fieldError(fromInput, 'chk-from-error');
const toError = fieldError(toInput, 'chk-to-error');

function updateRange(): void {
	if (!fromInput || !toInput) return;
	const from = fromInput.value.trim() ? parseAddress(fromInput.value) : null;
	const to = toInput.value.trim() ? parseAddress(toInput.value) : null;
	fromError(from && !from.ok ? from.error : null);
	toError(to && !to.ok ? to.error : null);
	if (!from?.ok || !to?.ok) {
		setState(rangeSignal, '—', null);
		setValue('chk-range-list', null);
		return;
	}
	if (from.value.version !== to.value.version) {
		toError('Las dos direcciones tienen que ser de la misma versión (IPv4 o IPv6).');
		setValue('chk-range-list', null);
		return;
	}
	const r = rangeToCidrList(from.value.version, from.value.value, to.value.value);
	if (!r.ok) {
		toError(r.error);
		setState(rangeSignal, 'RANGO · NO VÁLIDO', 'bad');
		setValue('chk-range-list', null);
		return;
	}
	const count = r.value.length;
	setState(rangeSignal, `${formatNumber(count)} ${count === 1 ? 'PREFIJO' : 'PREFIJOS'}`, null);
	setValue('chk-range-list', r.value.map(formatNet).join('\n'));
}

// --- Solapes ---
const ovInput = byId<HTMLTextAreaElement>('chk-ov-input');
const ovSignal = byId('chk-ov-signal');
const ovList = byId('chk-ov-list');
const ovError = fieldError(ovInput, 'chk-ov-error');

function updateOverlaps(): void {
	if (!ovInput || !ovList) return;
	ovList.replaceChildren();
	const parsed = parseNetworkList(ovInput.value, MAX_NETWORKS);
	if (!parsed.ok) {
		ovError(parsed.error);
		setState(ovSignal, '—', null);
		return;
	}
	if (parsed.value.length < 2) {
		ovError(null);
		setState(ovSignal, '—', null);
		return;
	}
	const r = findOverlaps(parsed.value);
	if (!r.ok) {
		ovError(r.error);
		setState(ovSignal, '—', null);
		return;
	}
	ovError(null);
	const { pairs, truncated } = r.value;
	if (pairs.length === 0) {
		setState(ovSignal, 'NO · SIN SOLAPES', 'ok');
		return;
	}
	setState(ovSignal, `SÍ · ${formatNumber(pairs.length)}${truncated ? '+' : ''} ${pairs.length === 1 ? 'SOLAPE' : 'SOLAPES'}`, 'bad');
	for (const p of pairs) {
		const li = document.createElement('li');
		const a = formatNet(p.a);
		const b = formatNet(p.b);
		li.textContent =
			p.relation === 'igual' ? `${a} está repetida.` : p.relation === 'a-contiene-b' ? `${a} contiene a ${b}.` : `${b} contiene a ${a}.`;
		ovList.append(li);
	}
	if (truncated) {
		const li = document.createElement('li');
		li.className = 'text-white/60';
		li.textContent = 'Hay más solapes: se muestran los primeros 500.';
		ovList.append(li);
	}
}

if (ipInput && netInput && fromInput && toInput && ovInput) {
	[ipInput, netInput].forEach((el) => el.addEventListener('input', updateInclusion));
	[fromInput, toInput].forEach((el) => el.addEventListener('input', updateRange));
	ovInput.addEventListener('input', updateOverlaps);
	onClearAll(() => {
		[ipInput, netInput, fromInput, toInput, ovInput].forEach((el) => (el.value = ''));
		updateInclusion();
		updateRange();
		updateOverlaps();
	});
	updateInclusion();
	updateRange();
	updateOverlaps();
}
