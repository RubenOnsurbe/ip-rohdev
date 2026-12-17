/** Microtexto del hero («$ ip calc 192.168.1.0/24»): refleja el último cálculo. */
import { byId } from './dom';

export const DEFAULT_COMMAND = '$ ip calc 192.168.1.0/24';

export function setHeroCommand(text: string | null): void {
	const el = byId('hero-command');
	if (el) el.textContent = text ?? DEFAULT_COMMAND;
}
