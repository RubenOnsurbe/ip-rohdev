import { describe, expect, it } from 'vitest';
import { parseIpv4Cidr, parseIpv4Input } from './parse';

describe('parseIpv4Input', () => {
	const addr = 0xc0a8010a; // 192.168.1.10

	it.each([
		['192.168.1.10/24', 24],
		['192.168.1.10 255.255.255.0', 24],
		['192.168.1.10   255.255.255.0', 24],
		['192.168.1.10/255.255.255.0', 24],
		['192.168.1.10/0', 0],
		['192.168.1.10/32', 32],
		['192.168.1.10', null],
	])('lee %s', (input, prefix) => {
		expect(parseIpv4Input(input)).toEqual({ ok: true, value: { address: addr, prefix } });
	});

	it.each([
		['1.2.3.4/33', 'el máximo es 32'],
		['1.2.3.4/', 'Falta el prefijo'],
		['1.2.3.4/024', 'ceros a la izquierda'],
		['1.2.3.4/2/4', 'Sobra una barra'],
		['1.2.3.4 255.0.255.0', 'no es contigua'],
		['1.2.3.4/255.0.255.0', 'no es contigua'],
		['1.2.3.4 255.255.255.0 x', 'separadas por un espacio'],
		['256.1.1.1/24', 'máximo es 255'],
		['010.0.0.1/8', 'ceros a la izquierda'],
		['1.2.3/24', '4 octetos'],
		['', 'Escribe'],
	])('rechaza %s', (input, message) => {
		const r = parseIpv4Input(input);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.error).toContain(message);
	});
});

describe('parseIpv4Cidr', () => {
	it('exige prefijo', () => {
		expect(parseIpv4Cidr('10.0.0.0/8').ok).toBe(true);
		const r = parseIpv4Cidr('10.0.0.0');
		expect(r.ok).toBe(false);
	});
});
