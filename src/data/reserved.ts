/**
 * Rangos IPv4 de uso especial, con su RFC.
 * Fuente: registro de IANA «IPv4 Special-Purpose Address Registry» (RFC 6890) y RFC citados.
 * Gana el rango más específico que contiene la dirección.
 */

export type Ipv4Kind =
	| 'privada'
	| 'publica'
	| 'loopback'
	| 'link-local'
	| 'cgnat'
	| 'multicast'
	| 'documentacion'
	| 'reservada'
	| 'broadcast';

export interface ReservedIpv4 {
	cidr: string;
	kind: Ipv4Kind;
	/** Descripción corta en español. */
	name: string;
	rfc: string;
}

export const RESERVED_IPV4: readonly ReservedIpv4[] = [
	{ cidr: '0.0.0.0/8', kind: 'reservada', name: 'Esta red', rfc: 'RFC 1122' },
	{ cidr: '10.0.0.0/8', kind: 'privada', name: 'Privada', rfc: 'RFC 1918' },
	{ cidr: '100.64.0.0/10', kind: 'cgnat', name: 'CGNAT (espacio compartido)', rfc: 'RFC 6598' },
	{ cidr: '127.0.0.0/8', kind: 'loopback', name: 'Loopback', rfc: 'RFC 1122' },
	{ cidr: '169.254.0.0/16', kind: 'link-local', name: 'Link-local', rfc: 'RFC 3927' },
	{ cidr: '172.16.0.0/12', kind: 'privada', name: 'Privada', rfc: 'RFC 1918' },
	{ cidr: '192.0.0.0/24', kind: 'reservada', name: 'Asignaciones de protocolo del IETF', rfc: 'RFC 6890' },
	{ cidr: '192.0.2.0/24', kind: 'documentacion', name: 'Documentación (TEST-NET-1)', rfc: 'RFC 5737' },
	{ cidr: '192.88.99.0/24', kind: 'reservada', name: 'Relay 6to4 (obsoleto)', rfc: 'RFC 7526' },
	{ cidr: '192.168.0.0/16', kind: 'privada', name: 'Privada', rfc: 'RFC 1918' },
	{ cidr: '198.18.0.0/15', kind: 'reservada', name: 'Pruebas de rendimiento', rfc: 'RFC 2544' },
	{ cidr: '198.51.100.0/24', kind: 'documentacion', name: 'Documentación (TEST-NET-2)', rfc: 'RFC 5737' },
	{ cidr: '203.0.113.0/24', kind: 'documentacion', name: 'Documentación (TEST-NET-3)', rfc: 'RFC 5737' },
	{ cidr: '224.0.0.0/4', kind: 'multicast', name: 'Multicast', rfc: 'RFC 5771' },
	{ cidr: '240.0.0.0/4', kind: 'reservada', name: 'Reservada para uso futuro', rfc: 'RFC 1112' },
	{ cidr: '255.255.255.255/32', kind: 'broadcast', name: 'Broadcast limitado', rfc: 'RFC 919' },
];

export const IPV4_KIND_LABEL: Record<Ipv4Kind, string> = {
	privada: 'Privada',
	publica: 'Pública',
	loopback: 'Loopback',
	'link-local': 'Link-local',
	cgnat: 'CGNAT',
	multicast: 'Multicast',
	documentacion: 'Documentación',
	reservada: 'Reservada',
	broadcast: 'Broadcast limitado',
};
