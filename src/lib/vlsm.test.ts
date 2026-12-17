import { describe, expect, it } from 'vitest';
import { formatIpv4, parseIpv4 } from './ipv4';
import { parseNeeds, planVlsm, splitEqual } from './vlsm';

const ip = (s: string) => {
	const r = parseIpv4(s);
	if (!r.ok) throw new Error(r.error);
	return r.value;
};

describe('splitEqual', () => {
	it('/24 en 4 → cuatro /26', () => {
		const r = splitEqual(ip('192.168.1.0'), 24, 4);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.value.newPrefix).toBe(26);
		expect(r.value.rows.map((x) => `${formatIpv4(x.network)}/${x.prefix}`)).toEqual([
			'192.168.1.0/26',
			'192.168.1.64/26',
			'192.168.1.128/26',
			'192.168.1.192/26',
		]);
		expect(r.value.rows[3].available).toBe(62);
		expect(formatIpv4(r.value.rows[3].broadcast)).toBe('192.168.1.255');
	});

	it('5 subredes usan /27 y dejan 3 libres', () => {
		const r = splitEqual(ip('10.0.0.0'), 24, 5);
		if (!r.ok) throw new Error(r.error);
		expect(r.value.newPrefix).toBe(27);
		expect(r.value.capacity).toBe(8);
		expect(r.value.rows).toHaveLength(5);
	});

	it('normaliza una dirección con bits de host', () => {
		const r = splitEqual(ip('192.168.1.77'), 24, 2);
		if (!r.ok) throw new Error(r.error);
		expect(formatIpv4(r.value.rows[0].network)).toBe('192.168.1.0');
	});

	it('respeta el límite de filas', () => {
		const r = splitEqual(ip('10.0.0.0'), 8, 65536, 4096);
		if (!r.ok) throw new Error(r.error);
		expect(r.value.newPrefix).toBe(24);
		expect(r.value.rows).toHaveLength(4096);
	});

	it('rechaza lo imposible', () => {
		expect(splitEqual(ip('192.168.1.0'), 30, 8).ok).toBe(false);
		expect(splitEqual(ip('192.168.1.0'), 24, 0).ok).toBe(false);
	});
});

describe('parseNeeds', () => {
	it('lee nombre y hosts', () => {
		expect(parseNeeds('Administración 50\nWifi invitados, 120\n\n  10  ')).toEqual({
			ok: true,
			value: [
				{ name: 'Administración', hosts: 50 },
				{ name: 'Wifi invitados', hosts: 120 },
				{ name: 'Subred 3', hosts: 10 },
			],
		});
	});

	it('errores claros', () => {
		const r = parseNeeds('Servidores\n');
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.error).toContain('Línea 1');
		expect(parseNeeds('').ok).toBe(false);
		expect(parseNeeds('x 0').ok).toBe(false);
	});
});

describe('planVlsm', () => {
	const needs = [
		{ name: 'Administración', hosts: 50 },
		{ name: 'Wifi invitados', hosts: 120 },
		{ name: 'Servidores', hosts: 10 },
	];

	it('asigna de mayor a menor sin solaparse', () => {
		const plan = planVlsm(ip('192.168.10.0'), 24, needs);
		expect(plan.unplaced).toEqual([]);
		expect(plan.rows.map((r) => [r.name, `${formatIpv4(r.network)}/${r.prefix}`, r.available, r.spare])).toEqual([
			['Wifi invitados', '192.168.10.0/25', 126, 6],
			['Administración', '192.168.10.128/26', 62, 12],
			['Servidores', '192.168.10.192/28', 14, 4],
		]);
		for (let i = 1; i < plan.rows.length; i += 1) {
			expect(plan.rows[i].network).toBeGreaterThan(plan.rows[i - 1].broadcast);
		}
	});

	it('caso que cabe exacto', () => {
		const plan = planVlsm(ip('10.0.0.0'), 24, [
			{ name: 'A', hosts: 126 },
			{ name: 'B', hosts: 62 },
			{ name: 'C', hosts: 62 },
		]);
		expect(plan.unplaced).toEqual([]);
		expect(plan.needed).toBe(256);
		expect(plan.available).toBe(256);
		expect(formatIpv4(plan.rows[2].broadcast)).toBe('10.0.0.255');
	});

	it('caso que no cabe: dice cuánto falta', () => {
		const plan = planVlsm(ip('192.168.10.0'), 25, needs);
		expect(plan.unplaced.map((n) => n.name)).toEqual(['Administración', 'Servidores']);
		expect(plan.needed).toBe(128 + 64 + 16);
		expect(plan.available).toBe(128);
		expect(plan.minPrefix).toBe(24);
	});

	it('/31 y /32 para 2 y 1 hosts', () => {
		const plan = planVlsm(ip('10.0.0.0'), 29, [
			{ name: 'Enlace', hosts: 2 },
			{ name: 'Loopback', hosts: 1 },
		]);
		expect(plan.rows.map((r) => r.prefix)).toEqual([31, 32]);
	});
});
