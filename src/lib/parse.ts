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
import { makeNet, type IpVersion, type Net } from './net';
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

export interface ParsedAddress {
	version: IpVersion;
	value: bigint;
}

/** Una dirección IPv4 o IPv6, sin prefijo. */
export function parseAddress(input: string): Result<ParsedAddress> {
	const text = input.trim();
	if (text === '') return fail('Escribe una dirección IP.');
	if (text.includes('/')) return fail('Escribe solo la dirección, sin prefijo.');
	if (text.includes(':')) {
		const r = parseIpv6(text);
		return r.ok ? ok({ version: 6, value: r.value }) : r;
	}
	const r = parseIpv4(text);
	return r.ok ? ok({ version: 4, value: BigInt(r.value) }) : r;
}

/**
 * Una red IPv4 o IPv6. Sin prefijo se toma como un solo host (/32 o /128).
 * Si trae bits de host (192.168.1.10/24), se normaliza a la red.
 */
export function parseNetwork(input: string): Result<Net> {
	const text = input.trim();
	if (text.includes(':')) {
		const r = parseIpv6Input(text);
		if (!r.ok) return r;
		return ok(makeNet(6, r.value.address, r.value.prefix ?? 128));
	}
	const r = parseIpv4Input(text);
	if (!r.ok) return r;
	return ok(makeNet(4, BigInt(r.value.address), r.value.prefix ?? 32));
}

/** Lista de redes, una por línea (las líneas vacías se ignoran). */
export function parseNetworkList(text: string, max: number): Result<Net[]> {
	const nets: Net[] = [];
	const lines = text.split(/\r?\n/);
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i].trim();
		if (!line) continue;
		if (nets.length >= max) return fail(`Demasiadas redes: el máximo es ${max.toLocaleString('es-ES')}.`);
		const r = parseNetwork(line);
		if (!r.ok) return fail(`Línea ${i + 1}: ${r.error}`);
		nets.push(r.value);
	}
	return ok(nets);
}
