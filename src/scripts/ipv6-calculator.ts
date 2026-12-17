/** Calculadora IPv6: cálculo en vivo con BigInt. */
import {
	calcIpv6,
	expandIpv6,
	formatAddressCount,
	formatIpv6,
	reversePointer6,
	reverseZone6,
} from '../lib/ipv6';
import { parseIpv6Input } from '../lib/parse';
import { classifyIpv6 } from '../lib/ranges';
import { byId, debounce, onClearAll, setFieldError, setValue } from './dom';
import { setHeroCommand } from './hero';
import { copyShareLink, readSharedValue } from './share';
import { activateTab } from './tabs';

const input = byId<HTMLInputElement>('ipv6-input');
const error = byId('ipv6-error');
const signal = byId('ipv6-signal');
const linkButton = byId<HTMLButtonElement>('ipv6-link');

const RESULT_IDS = ['compressed', 'expanded', 'network', 'first', 'last', 'total', 'kind', 'zone', 'ptr'].map(
	(k) => `ipv6-r-${k}`,
);

let shareValue: string | null = null;

const showError = debounce((message: string | null) => {
	if (input) setFieldError(input, error, message);
}, 400);

function clearResults(signalText: string): void {
	RESULT_IDS.forEach((id) => setValue(id, null));
	if (signal) signal.textContent = signalText;
	shareValue = null;
	if (linkButton) linkButton.disabled = true;
}

function update(announce = true): void {
	if (!input) return;
	if (input.value.trim() === '') {
		showError(null);
		clearResults('ESPERANDO · DIRECCIÓN');
		return;
	}
	const parsed = parseIpv6Input(input.value);
	if (!parsed.ok) {
		showError(parsed.error);
		clearResults('ENTRADA · NO VÁLIDA');
		return;
	}
	showError(null);
	const { address } = parsed.value;
	const prefix = parsed.value.prefix ?? 128;
	const n = calcIpv6(address, prefix);
	const kind = classifyIpv6(address);

	setValue('ipv6-r-compressed', formatIpv6(address));
	setValue('ipv6-r-expanded', expandIpv6(address));
	setValue('ipv6-r-network', `${formatIpv6(n.network)}/${prefix}`);
	setValue('ipv6-r-first', formatIpv6(n.network));
	setValue('ipv6-r-last', formatIpv6(n.last));
	setValue('ipv6-r-total', formatAddressCount(prefix));
	setValue('ipv6-r-kind', kind.range ? `${kind.name} · ${kind.range} · ${kind.rfc}` : `${kind.name} · ${kind.rfc}`);
	setValue('ipv6-r-zone', reverseZone6(n.network, prefix));
	setValue('ipv6-r-ptr', reversePointer6(address));

	if (signal) signal.textContent = 'RED · VÁLIDA';
	shareValue = `${formatIpv6(address)}/${prefix}`;
	if (linkButton) linkButton.disabled = false;
	if (announce) setHeroCommand(`$ ip calc ${shareValue}`);
}

if (input) {
	input.addEventListener('input', () => update());
	document.querySelectorAll<HTMLButtonElement>('[data-ipv6-example]').forEach((button) => {
		button.addEventListener('click', () => {
			input.value = button.dataset.ipv6Example ?? '';
			update();
			input.focus();
		});
	});
	linkButton?.addEventListener('click', () => {
		if (shareValue && linkButton) copyShareLink(linkButton, shareValue);
	});
	onClearAll(() => {
		input.value = '';
		update(false);
	});

	// Enlace compartido con una IPv6: se carga y se abre su pestaña.
	const shared = readSharedValue();
	if (shared && shared.includes(':') && parseIpv6Input(shared).ok) {
		input.value = shared;
		activateTab('ipv6');
		update();
	} else {
		update(false);
	}
}
