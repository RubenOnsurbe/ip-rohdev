/**
 * División de una red IPv4: en subredes iguales o por necesidades (VLSM).
 * Enteros sin signo de 32 bits; los tamaños se suman con Number (2^32 cabe sin perder precisión).
 */
import { prefixForHosts, prefixToMask, usableHostsForPrefix } from './ipv4';
import { fail, ok, type Result } from './result';

/** Filas que se pintan en la tabla; por encima, solo CSV. */
export const MAX_TABLE_ROWS = 4096;
/** Filas que se exportan como máximo. */
export const MAX_EXPORT_ROWS = 65536;
/** Necesidades que se aceptan en VLSM. */
export const MAX_NEEDS = 4096;

export interface SubnetRow {
	name: string;
	/** Hosts pedidos (solo en VLSM). */
	requested: number | null;
	network: number;
	prefix: number;
	mask: number;
	firstUsable: number;
	lastUsable: number;
	broadcast: number;
	available: number;
	/** Hosts que sobran (solo en VLSM). */
	spare: number | null;
}

export function makeRow(name: string, network: number, prefix: number, requested: number | null): SubnetRow {
	const size = 2 ** (32 - prefix);
	const broadcast = network + size - 1;
	const available = usableHostsForPrefix(prefix);
	const first = prefix >= 31 ? network : network + 1;
	const last = prefix >= 31 ? broadcast : broadcast - 1;
	return {
		name,
		requested,
		network,
		prefix,
		mask: prefixToMask(prefix),
		firstUsable: first,
		lastUsable: last,
		broadcast,
		available,
		spare: requested === null ? null : available - requested,
	};
}

export interface EqualSplit {
	newPrefix: number;
	/** Subredes pedidas. */
	count: number;
	/** Subredes que caben con ese prefijo (potencia de 2 ≥ count). */
	capacity: number;
	/** Primeras `count` subredes, como mucho `limit`. */
	rows: SubnetRow[];
}

/** Divide la red en `count` subredes iguales (el prefijo se alarga lo justo). */
export function splitEqual(network: number, prefix: number, count: number, limit = MAX_TABLE_ROWS): Result<EqualSplit> {
	if (!Number.isInteger(count) || count < 1) return fail('Indica cuántas subredes quieres: un número entero mayor que 0.');
	const extraBits = Math.ceil(Math.log2(count));
	const newPrefix = prefix + extraBits;
	if (newPrefix > 32) {
		const max = 2 ** (32 - prefix);
		return fail(`Una /${prefix} no se puede dividir en ${count.toLocaleString('es-ES')} subredes: como mucho caben ${max.toLocaleString('es-ES')} (/32).`);
	}
	const base = network - (network % 2 ** (32 - prefix));
	const size = 2 ** (32 - newPrefix);
	const rows: SubnetRow[] = [];
	for (let i = 0; i < Math.min(count, limit); i += 1) {
		rows.push(makeRow(`Subred ${i + 1}`, base + i * size, newPrefix, null));
	}
	return ok({ newPrefix, count, capacity: 2 ** extraBits, rows });
}

export interface Need {
	name: string;
	hosts: number;
}

/**
 * Lee necesidades, una por línea: «Administración 50», «Wifi invitados, 120» o solo «10».
 * El número de hosts va al final.
 */
export function parseNeeds(text: string): Result<Need[]> {
	const needs: Need[] = [];
	const lines = text.split(/\r?\n/);
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i].trim();
		if (!line) continue;
		const match = line.match(/^(.*?)[\s,;:\t]*(\d+)$/);
		if (!match) return fail(`Línea ${i + 1}: pon el número de hosts al final, por ejemplo «Wifi invitados 120».`);
		const hosts = Number(match[2]);
		if (!Number.isSafeInteger(hosts) || hosts < 1) return fail(`Línea ${i + 1}: el número de hosts tiene que ser mayor que 0.`);
		if (hosts > 2 ** 32 - 2) return fail(`Línea ${i + 1}: ${hosts.toLocaleString('es-ES')} hosts no caben ni en una /0.`);
		needs.push({ name: match[1].trim() || `Subred ${needs.length + 1}`, hosts });
		if (needs.length > MAX_NEEDS) return fail(`Demasiadas subredes: el máximo es ${MAX_NEEDS.toLocaleString('es-ES')}.`);
	}
	if (needs.length === 0) return fail('Escribe al menos una subred con su número de hosts.');
	return ok(needs);
}

export interface VlsmPlan {
	rows: SubnetRow[];
	/** Necesidades que no han cabido. */
	unplaced: Need[];
	/** Direcciones que ocupan todos los bloques. */
	needed: number;
	/** Direcciones de la red de partida. */
	available: number;
	/** Prefijo más largo de una red que lo contendría todo. */
	minPrefix: number | null;
}

/** Asigna las subredes de mayor a menor, sin solaparse. */
export function planVlsm(network: number, prefix: number, needs: Need[]): VlsmPlan {
	const available = 2 ** (32 - prefix);
	const base = network - (network % available);
	const end = base + available;
	// Orden estable de mayor a menor: con bloques potencia de 2 en orden decreciente,
	// cada bloque empieza alineado sin dejar huecos.
	const sorted = needs.map((need, i) => ({ need, i })).sort((a, b) => b.need.hosts - a.need.hosts || a.i - b.i);

	const rows: SubnetRow[] = [];
	const unplaced: Need[] = [];
	let cursor = base;
	let needed = 0;
	for (const { need } of sorted) {
		const p = prefixForHosts(need.hosts) ?? 0;
		const size = 2 ** (32 - p);
		needed += size;
		const start = Math.ceil(cursor / size) * size;
		if (start + size > end) {
			unplaced.push(need);
			continue;
		}
		rows.push(makeRow(need.name, start, p, need.hosts));
		cursor = start + size;
	}

	let minPrefix: number | null = null;
	for (let p = 32; p >= 0; p -= 1) {
		if (2 ** (32 - p) >= needed) {
			minPrefix = p;
			break;
		}
	}
	return { rows, unplaced, needed, available, minPrefix };
}
