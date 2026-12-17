/**
 * Red genérica IPv4 o IPv6 sobre BigInt, para resumir, comprobar solapes y pasar rangos a CIDR
 * con el mismo código en las dos versiones.
 */
import { formatIpv4 } from './ipv4';
import { formatIpv6 } from './ipv6';

export type IpVersion = 4 | 6;

export interface Net {
	version: IpVersion;
	/** Primera dirección (la red, ya normalizada). */
	start: bigint;
	prefix: number;
}

export const bitsOf = (version: IpVersion) => (version === 4 ? 32 : 128);

export function hostMask(version: IpVersion, prefix: number): bigint {
	return (1n << BigInt(bitsOf(version) - prefix)) - 1n;
}

/** Normaliza la dirección a la red de su prefijo. */
export function makeNet(version: IpVersion, address: bigint, prefix: number): Net {
	return { version, start: address & ~hostMask(version, prefix), prefix };
}

export const netEnd = (net: Net) => net.start | hostMask(net.version, net.prefix);
export const netSize = (net: Net) => 1n << BigInt(bitsOf(net.version) - net.prefix);

export function formatAddress(version: IpVersion, value: bigint): string {
	return version === 4 ? formatIpv4(Number(value)) : formatIpv6(value);
}

export const formatNet = (net: Net) => `${formatAddress(net.version, net.start)}/${net.prefix}`;

export const netContains = (outer: Net, inner: Net) =>
	outer.version === inner.version && outer.start <= inner.start && netEnd(inner) <= netEnd(outer);

export const netsOverlap = (a: Net, b: Net) => a.version === b.version && a.start <= netEnd(b) && b.start <= netEnd(a);

const log2 = (power: bigint) => power.toString(2).length - 1;

/** Lista mínima de prefijos que cubre exactamente el rango [start, end]. */
export function rangeToCidrs(version: IpVersion, start: bigint, end: bigint): Net[] {
	const bits = bitsOf(version);
	const result: Net[] = [];
	let current = start;
	while (current <= end) {
		// Bloque más grande alineado en `current` (su bit a 1 más bajo)…
		let size = current === 0n ? 1n << BigInt(bits) : current & -current;
		// …que no se pase del final.
		while (size > end - current + 1n) size >>= 1n;
		result.push({ version, start: current, prefix: bits - log2(size) });
		current += size;
	}
	return result;
}
