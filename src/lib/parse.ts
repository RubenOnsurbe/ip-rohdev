/**
 * Lectura de lo que escribe el usuario en un solo campo.
 *
 * IPv4 admite:
 *   192.168.1.10/24
 *   192.168.1.10 255.255.255.0
 *   192.168.1.10/255.255.255.0
 *   192.168.1.10            (el prefijo llega aparte, del selector)
 *
 * IPv6 admite 2001:db8::1/64 o solo la dirección (se toma /128).
 */
import { parseIpv4, parseMask, parsePrefix } from './ipv4';
import { parseIpv6 } from './ipv6';
import { fail, ok, type Result } from './result';

export interface Ipv4Input {
	address: number;
	/** `null` si el texto no trae prefijo ni máscara. */
	prefix: number | null;
}

export function parseIpv4Input(input: string): Result<Ipv4Input> {
	const text = input.trim();
	if (text === '') return fail('Escribe una dirección IPv4.');

	let addressText = text;
	let suffix: string | null = null;
	const slash = text.indexOf('/');
	if (slash !== -1) {
		addressText = text.slice(0, slash);
		suffix = text.slice(slash + 1);
		if (suffix.includes('/')) return fail('Sobra una barra: escribe solo una, por ejemplo 192.168.1.0/24.');
	} else {
		const pieces = text.split(/\s+/);
		if (pieces.length > 2) return fail('Escribe la dirección y, si quieres, la máscara separadas por un espacio.');
		if (pieces.length === 2) {
			addressText = pieces[0];
			suffix = pieces[1];
		}
	}

	const address = parseIpv4(addressText);
	if (!address.ok) return address;
	if (suffix === null) return ok({ address: address.value, prefix: null });

	const suffixText = suffix.trim();
	// Con puntos es una máscara; sin puntos, un prefijo.
	const prefix = suffixText.includes('.') ? parseMask(suffixText) : parsePrefix(suffixText, 32);
	if (!prefix.ok) return prefix;
	return ok({ address: address.value, prefix: prefix.value });
}

/** Red en CIDR obligatoria («10.0.0.0/8» o con máscara). */
export function parseIpv4Cidr(input: string): Result<{ address: number; prefix: number }> {
	const parsed = parseIpv4Input(input);
	if (!parsed.ok) return parsed;
	if (parsed.value.prefix === null) return fail('Falta el prefijo: escribe la red como 10.0.0.0/8.');
	return ok({ address: parsed.value.address, prefix: parsed.value.prefix });
}

export interface Ipv6Input {
	address: bigint;
	/** `null` si el texto no trae prefijo. */
	prefix: number | null;
}

export function parseIpv6Input(input: string): Result<Ipv6Input> {
	const text = input.trim();
	if (text === '') return fail('Escribe una dirección IPv6.');
	const parts = text.split('/');
	if (parts.length > 2) return fail('Sobra una barra: escribe solo una, por ejemplo 2001:db8::/32.');
	const address = parseIpv6(parts[0]);
	if (!address.ok) return address;
	if (parts.length === 1) return ok({ address: address.value, prefix: null });
	const prefix = parsePrefix(parts[1], 128);
	if (!prefix.ok) return prefix;
	return ok({ address: address.value, prefix: prefix.value });
}
