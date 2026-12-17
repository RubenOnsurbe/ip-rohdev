import { describe, expect, it } from 'vitest';
import { formatNet, netContains, netsOverlap, type Net } from './net';
import { parseAddress, parseNetwork, parseNetworkList } from './parse';
import { findOverlaps, rangeToCidrList, summarize } from './summarize';

const nets = (...list: string[]): Net[] => {
	const r = parseNetworkList(list.join('\n'), 4096);
	if (!r.ok) throw new Error(r.error);
	return r.value;
};
const net = (s: string) => nets(s)[0];
const addr = (s: string) => {
	const r = parseAddress(s);
	if (!r.ok) throw new Error(r.error);
	return r.value;
};

describe('summarize', () => {
	it('192.168.0.0/24 + 192.168.1.0/24 → 192.168.0.0/23', () => {
		const r = summarize(nets('192.168.0.0/24', '192.168.1.0/24'));
		if (!r.ok) throw new Error(r.error);
		expect(formatNet(r.value.supernet)).toBe('192.168.0.0/23');
		expect(r.value.exact.map(formatNet)).toEqual(['192.168.0.0/23']);
		expect(r.value.extra).toBe(0n);
	});

	it('no contiguas: el resumen incluye direcciones de más', () => {
		const r = summarize(nets('10.0.0.0/24', '10.0.2.0/24'));
		if (!r.ok) throw new Error(r.error);
		expect(formatNet(r.value.supernet)).toBe('10.0.0.0/22');
		expect(r.value.exact.map(formatNet)).toEqual(['10.0.0.0/24', '10.0.2.0/24']);
		expect(r.value.extra).toBe(512n);
	});

	it('cuatro /24 seguidas → una /22; con solapes y desorden', () => {
		const r = summarize(nets('172.16.3.0/24', '172.16.1.0/24', '172.16.0.0/24', '172.16.2.0/24', '172.16.2.128/25'));
		if (!r.ok) throw new Error(r.error);
		expect(formatNet(r.value.supernet)).toBe('172.16.0.0/22');
		expect(r.value.exact.map(formatNet)).toEqual(['172.16.0.0/22']);
	});

	it('cobertura exacta mínima con tramos impares', () => {
		const r = summarize(nets('10.0.0.0/24', '10.0.1.0/24', '10.0.2.0/24'));
		if (!r.ok) throw new Error(r.error);
		expect(r.value.exact.map(formatNet)).toEqual(['10.0.0.0/23', '10.0.2.0/24']);
		expect(formatNet(r.value.supernet)).toBe('10.0.0.0/22');
		expect(r.value.extra).toBe(256n);
	});

	it('IPv6', () => {
		const r = summarize(nets('2001:db8:0:0::/64', '2001:db8:0:1::/64'));
		if (!r.ok) throw new Error(r.error);
		expect(formatNet(r.value.supernet)).toBe('2001:db8::/63');
	});

	it('una sola red y redes con bits de host', () => {
		const r = summarize(nets('192.168.1.10/24'));
		if (!r.ok) throw new Error(r.error);
		expect(formatNet(r.value.supernet)).toBe('192.168.1.0/24');
	});

	it('rechaza mezclar versiones', () => {
		const r = summarize(nets('10.0.0.0/8', '2001:db8::/32'));
		expect(r.ok).toBe(false);
	});
});

describe('inclusión y solapes', () => {
	it('IP dentro y fuera', () => {
		const n = net('192.168.1.0/24');
		const ipIn = addr('192.168.1.200');
		const ipOut = addr('192.168.2.1');
		expect(netContains(n, { version: 4, start: ipIn.value, prefix: 32 })).toBe(true);
		expect(netContains(n, { version: 4, start: ipOut.value, prefix: 32 })).toBe(false);
		const n6 = net('2001:db8::/32');
		expect(netContains(n6, { version: 6, start: addr('2001:db8:ffff::1').value, prefix: 128 })).toBe(true);
		expect(netContains(n6, { version: 6, start: addr('2001:db9::1').value, prefix: 128 })).toBe(false);
	});

	it('detecta solapes', () => {
		expect(netsOverlap(net('10.0.0.0/8'), net('10.20.0.0/16'))).toBe(true);
		expect(netsOverlap(net('10.0.0.0/16'), net('10.1.0.0/16'))).toBe(false);
		const r = findOverlaps(nets('10.0.0.0/16', '192.168.0.0/24', '10.0.5.0/24', '10.1.0.0/16', '10.0.0.0/16'));
		if (!r.ok) throw new Error(r.error);
		const pairs = r.value.pairs.map((p) => `${formatNet(p.a)} ${p.relation} ${formatNet(p.b)}`).sort();
		expect(pairs).toEqual([
			'10.0.0.0/16 a-contiene-b 10.0.5.0/24',
			'10.0.0.0/16 igual 10.0.0.0/16',
			'10.0.5.0/24 b-contiene-a 10.0.0.0/16',
		]);
	});

	it('sin solapes', () => {
		const r = findOverlaps(nets('10.0.0.0/24', '10.0.1.0/24', '2001:db8::/32'.replace('2001:db8::/32', '10.0.2.0/24')));
		if (!r.ok) throw new Error(r.error);
		expect(r.value.pairs).toEqual([]);
	});

	it('el orden respeta lo escrito (b contiene a)', () => {
		const r = findOverlaps(nets('10.0.5.0/24', '10.0.0.0/16'));
		if (!r.ok) throw new Error(r.error);
		expect(r.value.pairs[0].relation).toBe('b-contiene-a');
		expect(formatNet(r.value.pairs[0].a)).toBe('10.0.5.0/24');
	});
});

describe('rango a CIDR', () => {
	const range = (a: string, b: string) => {
		const s = addr(a);
		const e = addr(b);
		const r = rangeToCidrList(s.version, s.value, e.value);
		if (!r.ok) throw new Error(r.error);
		return r.value.map(formatNet);
	};

	it('10.0.0.5 – 10.0.0.130', () => {
		expect(range('10.0.0.5', '10.0.0.130')).toEqual([
			'10.0.0.5/32',
			'10.0.0.6/31',
			'10.0.0.8/29',
			'10.0.0.16/28',
			'10.0.0.32/27',
			'10.0.0.64/26',
			'10.0.0.128/31',
			'10.0.0.130/32',
		]);
	});

	it('rangos alineados y bordes', () => {
		expect(range('192.168.0.0', '192.168.1.255')).toEqual(['192.168.0.0/23']);
		expect(range('0.0.0.0', '255.255.255.255')).toEqual(['0.0.0.0/0']);
		expect(range('10.0.0.1', '10.0.0.1')).toEqual(['10.0.0.1/32']);
		expect(range('2001:db8::', '2001:db8::ff')).toEqual(['2001:db8::/120']);
		expect(range('::', 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff')).toEqual(['::/0']);
	});

	it('rechaza rangos al revés', () => {
		expect(rangeToCidrList(4, 10n, 5n).ok).toBe(false);
	});
});

describe('parseNetwork', () => {
	it('sin prefijo es un host', () => {
		expect(formatNet(net('10.0.0.1'))).toBe('10.0.0.1/32');
		expect(formatNet(net('2001:db8::1'))).toBe('2001:db8::1/128');
	});
	it('errores con número de línea', () => {
		const r = parseNetworkList('10.0.0.0/8\n\n300.0.0.0/8', 10);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.error).toMatch(/^Línea 3:/);
		const p = parseNetwork('10.0.0.0/33');
		expect(p.ok).toBe(false);
	});
});
