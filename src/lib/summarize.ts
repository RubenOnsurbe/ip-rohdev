/**
 * Resumen de rutas (supernetting) y comprobaciones: inclusión, solapes y rango a CIDR.
 * Vale para IPv4 e IPv6 (no mezcladas).
 */
import { bitsOf, hostMask, netEnd, netSize, rangeToCidrs, type IpVersion, type Net } from './net';
import { fail, ok, type Result } from './result';

/** Máximo de redes que se aceptan de una vez, para no colgar el navegador. */
export const MAX_NETWORKS = 4096;
/** Máximo de pares solapados que se listan. */
export const MAX_OVERLAP_PAIRS = 500;

function sameVersion(nets: Net[]): Result<IpVersion> {
	if (nets.length === 0) return fail('Escribe al menos una red.');
	const version = nets[0].version;
	if (nets.some((n) => n.version !== version)) return fail('Mezclas IPv4 e IPv6: escribe solo redes de una versión.');
	return ok(version);
}

/** Une redes en intervalos [inicio, fin] ordenados y sin solapes (contiguos se unen). */
export function mergeIntervals(nets: Net[]): Array<[bigint, bigint]> {
	const sorted = nets.map((n) => [n.start, netEnd(n)] as [bigint, bigint]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
	const merged: Array<[bigint, bigint]> = [];
	for (const [s, e] of sorted) {
		const last = merged[merged.length - 1];
		if (last && s <= last[1] + 1n) {
			if (e > last[1]) last[1] = e;
		} else {
			merged.push([s, e]);
		}
	}
	return merged;
}

export interface Summary {
	version: IpVersion;
	/** Red más pequeña que contiene todas. */
	supernet: Net;
	/** Lista mínima de prefijos que cubre exactamente las redes dadas. */
	exact: Net[];
	/** Direcciones que cubren las redes dadas (sin contar solapes dos veces). */
	covered: bigint;
	/** Direcciones del resumen que no estaban en la lista. */
	extra: bigint;
}

export function summarize(nets: Net[]): Result<Summary> {
	if (nets.length > MAX_NETWORKS) return fail(`Demasiadas redes: el máximo es ${MAX_NETWORKS.toLocaleString('es-ES')}.`);
	const v = sameVersion(nets);
	if (!v.ok) return v;
	const version = v.value;
	const bits = bitsOf(version);

	const merged = mergeIntervals(nets);
	const min = merged[0][0];
	const max = merged[merged.length - 1][1];
	// Prefijo común: bits iguales a la izquierda entre la primera y la última dirección.
	const diff = min ^ max;
	const prefix = diff === 0n ? bits : bits - diff.toString(2).length;
	const supernet: Net = { version, start: min & ~hostMask(version, prefix), prefix };

	const exact = merged.flatMap(([s, e]) => rangeToCidrs(version, s, e));
	const covered = merged.reduce((sum, [s, e]) => sum + (e - s + 1n), 0n);
	return ok({ version, supernet, exact, covered, extra: netSize(supernet) - covered });
}

export interface OverlapPair {
	a: Net;
	b: Net;
	/** En CIDR, si dos redes se solapan, una contiene a la otra. */
	relation: 'igual' | 'a-contiene-b' | 'b-contiene-a';
}

export interface OverlapResult {
	pairs: OverlapPair[];
	/** true si hay más pares de los que se listan. */
	truncated: boolean;
}

/** Pares de redes que se solapan (barrido ordenado, sin comparar todas con todas). */
export function findOverlaps(nets: Net[]): Result<OverlapResult> {
	if (nets.length < 2) return fail('Escribe al menos dos redes.');
	if (nets.length > MAX_NETWORKS) return fail(`Demasiadas redes: el máximo es ${MAX_NETWORKS.toLocaleString('es-ES')}.`);
	const v = sameVersion(nets);
	if (!v.ok) return v;

	const order = nets
		.map((n, i) => ({ n, i }))
		// Por inicio; con el mismo inicio, la red mayor (prefijo menor) primero.
		.sort((x, y) => (x.n.start < y.n.start ? -1 : x.n.start > y.n.start ? 1 : x.n.prefix - y.n.prefix));
	const pairs: OverlapPair[] = [];
	let truncated = false;
	outer: for (let i = 0; i < order.length; i += 1) {
		const endI = netEnd(order[i].n);
		for (let j = i + 1; j < order.length && order[j].n.start <= endI; j += 1) {
			if (pairs.length >= MAX_OVERLAP_PAIRS) {
				truncated = true;
				break outer;
			}
			// Se respeta el orden en que el usuario las escribió.
			const [first, second] = order[i].i < order[j].i ? [order[i].n, order[j].n] : [order[j].n, order[i].n];
			const relation =
				first.prefix === second.prefix ? 'igual' : first.prefix < second.prefix ? 'a-contiene-b' : 'b-contiene-a';
			pairs.push({ a: first, b: second, relation });
		}
	}
	return ok({ pairs, truncated });
}

/** Rango de direcciones a la lista mínima de prefijos. */
export function rangeToCidrList(version: IpVersion, start: bigint, end: bigint): Result<Net[]> {
	if (start > end) return fail('La primera dirección tiene que ser menor o igual que la última.');
	const list = rangeToCidrs(version, start, end);
	return ok(list);
}
