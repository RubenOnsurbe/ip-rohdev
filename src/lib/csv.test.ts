import { describe, expect, it } from 'vitest';
import { escapeCsvCell, toCsv, toMarkdown, toPlainText } from './csv';

describe('escapeCsvCell', () => {
	it.each([
		['=SUM(A1:A9)', "'=SUM(A1:A9)"],
		['+34 600', "'+34 600"],
		['-2+3', "'-2+3"],
		['@cmd', "'@cmd"],
		['\t=1', "'\t=1"],
		['Wifi invitados', 'Wifi invitados'],
		['192.168.1.0/24', '192.168.1.0/24'],
		['a;b', '"a;b"'],
		['dice "hola"', '"dice ""hola"""'],
		['=HYPERLINK("http://x";"y")', '"\'=HYPERLINK(""http://x"";""y"")"'],
		['línea\nnueva', '"línea\nnueva"'],
	])('%s → %s', (input, expected) => {
		expect(escapeCsvCell(input)).toBe(expected);
	});
});

describe('formatos de tabla', () => {
	const headers = ['Nombre', 'Red'];
	const rows = [
		['=cmd|x', '10.0.0.0/24'],
		['B', '10.0.1.0/24'],
	];

	it('CSV con «;» y CRLF', () => {
		expect(toCsv(headers, rows)).toBe("Nombre;Red\r\n'=cmd|x;10.0.0.0/24\r\nB;10.0.1.0/24\r\n");
	});

	it('Markdown escapa las barras verticales', () => {
		expect(toMarkdown(headers, rows)).toBe(
			'| Nombre | Red |\n| --- | --- |\n| =cmd\\|x | 10.0.0.0/24 |\n| B | 10.0.1.0/24 |',
		);
	});

	it('texto con tabuladores', () => {
		expect(toPlainText(headers, [['a\tb', 'c']])).toBe('Nombre\tRed\na b\tc');
	});
});
