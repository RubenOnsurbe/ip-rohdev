/** Calculadora IPv4: cálculo en vivo, prefijo sincronizado con máscara y wildcard. */
import {
	calcIpv4,
	formatIpv4,
	ipv4Class,
	parseIpv4,
	parseMask,
	prefixToMask,
	prefixToWildcard,
	reversePointer,
	reverseZone,
	toBinary,
	toHex,
	wildcardToPrefix,
} from '../lib/ipv4';
import { parseIpv4Input } from '../lib/parse';
import { classifyIpv4 } from '../lib/ranges';
import { renderBinary } from './binary';
import { byId, debounce, formatNumber, onClearAll, setFieldError, setValue } from './dom';
import { setHeroCommand } from './hero';
import { copyShareLink, readSharedValue } from './share';

const input = byId<HTMLInputElement>('ipv4-input');
const select = byId<HTMLSelectElement>('ipv4-prefix');
const maskInput = byId<HTMLInputElement>('ipv4-mask');
const wildcardInput = byId<HTMLInputElement>('ipv4-wildcard');
const error = byId('ipv4-error');
const maskError = byId('ipv4-mask-error');
const wildcardError = byId('ipv4-wildcard-error');
const signal = byId('ipv4-signal');
const note = byId('ipv4-note');
const linkButton = byId<HTMLButtonElement>('ipv4-link');

const RESULT_IDS = [
	'address', 'network', 'broadcast', 'first', 'last', 'hosts', 'total', 'mask', 'wildcard',
	'cidr', 'kind', 'class', 'binary', 'hex', 'decimal', 'ptr', 'zone',
].map((k) => `ipv4-r-${k}`);

let shareValue: string | null = null;

const showError = debounce((message: string | null) => {
	if (input) setFieldError(input, error, message);
}, 400);

function clearResults(signalText: string): void {
	RESULT_IDS.forEach((id) => setValue(id, null));
	renderBinary('ipv4-binary', [], null);
	if (note) note.hidden = true;
	if (signal) signal.textContent = signalText;
	shareValue = null;
	if (linkButton) linkButton.disabled = true;
}

/** Sincroniza selector, máscara y wildcard con un prefijo. */
function syncPrefix(prefix: number): void {
	if (select) select.value = String(prefix);
	if (maskInput && document.activeElement !== maskInput) {
		maskInput.value = formatIpv4(prefixToMask(prefix));
		setFieldError(maskInput, maskError, null);
	}
	if (wildcardInput && document.activeElement !== wildcardInput) {
		wildcardInput.value = formatIpv4(prefixToWildcard(prefix));
		setFieldError(wildcardInput, wildcardError, null);
	}
}

function render(address: number, prefix: number): void {
	const n = calcIpv4(address, prefix);
	const kind = classifyIpv4(address);
	setValue('ipv4-r-address', formatIpv4(address));
	setValue('ipv4-r-network', formatIpv4(n.network));
	setValue('ipv4-r-broadcast', prefix >= 31 ? null : formatIpv4(n.broadcast));
	setValue('ipv4-r-first', formatIpv4(n.firstUsable));
	setValue('ipv4-r-last', formatIpv4(n.lastUsable));
	setValue('ipv4-r-hosts', formatNumber(n.usableHosts));
	setValue('ipv4-r-total', formatNumber(n.totalAddresses));
	setValue('ipv4-r-mask', formatIpv4(n.mask));
	setValue('ipv4-r-wildcard', formatIpv4(n.wildcard));
	setValue('ipv4-r-cidr', `${formatIpv4(n.network)}/${prefix}`);
	setValue('ipv4-r-kind', kind.rfc ? `${kind.name} · ${kind.range} · ${kind.rfc}` : kind.name);
	setValue('ipv4-r-class', ipv4Class(address));
	setValue('ipv4-r-binary', toBinary(address));
	setValue('ipv4-r-hex', toHex(address));
	setValue('ipv4-r-decimal', String(address));
	setValue('ipv4-r-ptr', reversePointer(address));
	setValue('ipv4-r-zone', reverseZone(n.network, prefix));

	if (note) {
		if (prefix === 31) {
			note.textContent =
				'/31: las 2 direcciones son utilizables. Se usa en enlaces punto a punto, donde no hace falta dirección de red ni de broadcast (RFC 3021).';
			note.hidden = false;
		} else if (prefix === 32) {
			note.textContent = '/32: una sola dirección. Se usa para un host concreto, una loopback o una ruta a un único equipo.';
			note.hidden = false;
		} else {
			note.hidden = true;
		}
	}

	renderBinary(
		'ipv4-binary',
		[
			{ label: 'Dirección', value: address },
			{ label: 'Máscara', value: n.mask },
			{ label: 'Red', value: n.network },
		],
		prefix,
	);

	if (signal) signal.textContent = 'RED · VÁLIDA';
	shareValue = `${formatIpv4(address)}/${prefix}`;
	if (linkButton) linkButton.disabled = false;
	setHeroCommand(`$ ip calc ${shareValue}`);
}

function update(): void {
	if (!input || !select) return;
	if (input.value.trim() === '') {
		showError(null);
		clearResults('ESPERANDO · DIRECCIÓN');
		return;
	}
	const parsed = parseIpv4Input(input.value);
	if (!parsed.ok) {
		showError(parsed.error);
		clearResults('ENTRADA · NO VÁLIDA');
		return;
	}
	showError(null);
	const prefix = parsed.value.prefix ?? Number(select.value);
	syncPrefix(prefix);
	render(parsed.value.address, prefix);
}

/** Cambio de prefijo desde el selector, la máscara o la wildcard. */
function applyPrefix(prefix: number): void {
	if (!input) return;
	syncPrefix(prefix);
	// Si el campo ya trae prefijo o máscara, se reescribe con el nuevo prefijo.
	const text = input.value.trim();
	const address = text.split(/[\s/]/)[0];
	if (/[\s/]/.test(text) && parseIpv4(address).ok) input.value = `${address}/${prefix}`;
	update();
}

if (input && select && maskInput && wildcardInput) {
	input.addEventListener('input', update);
	select.addEventListener('change', () => applyPrefix(Number(select.value)));

	maskInput.addEventListener('input', () => {
		const r = parseMask(maskInput.value);
		setFieldError(maskInput, maskError, r.ok ? null : r.error);
		if (r.ok) applyPrefix(r.value);
	});

	wildcardInput.addEventListener('input', () => {
		const r = parseIpv4(wildcardInput.value);
		const prefix = r.ok ? wildcardToPrefix(r.value) : null;
		const message = !r.ok
			? `Wildcard no válida. ${r.error}`
			: prefix === null
				? `La wildcard ${wildcardInput.value.trim()} no es contigua: los bits a 1 tienen que ir todos seguidos a la derecha.`
				: null;
		setFieldError(wildcardInput, wildcardError, message);
		if (prefix !== null) applyPrefix(prefix);
	});

	// Al salir de máscara o wildcard, se normalizan con el prefijo vigente.
	[maskInput, wildcardInput].forEach((el) => el.addEventListener('blur', () => syncPrefix(Number(select.value))));

	document.querySelectorAll<HTMLButtonElement>('[data-ipv4-example]').forEach((button) => {
		button.addEventListener('click', () => {
			input.value = button.dataset.ipv4Example ?? '';
			update();
			input.focus();
		});
	});

	linkButton?.addEventListener('click', () => {
		if (shareValue && linkButton) copyShareLink(linkButton, shareValue);
	});

	onClearAll(() => {
		input.value = '';
		syncPrefix(24);
		update();
	});

	// Enlace compartido: solo se lee al cargar.
	const shared = readSharedValue();
	if (shared && !shared.includes(':') && parseIpv4Input(shared).ok) input.value = shared;
	update();
}
