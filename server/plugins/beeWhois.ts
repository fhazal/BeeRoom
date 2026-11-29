// BeeRoom: "quiet" WHOIS for the people list profile card. A normal /whois
// opens a query window with the answer; a quiet one sends the answer straight
// back to the card instead and opens nothing.
import type Network from "../models/network";
import type {BeeWhoisData} from "../../shared/types/beeWhois";

const PENDING_MS = 30 * 1000;
const pending = new WeakMap<Network, Map<string, number>>();

// Nicks only: no spaces, no masks or lists (a WHOIS for "a,b" or "*" would
// answer for many users and could flood the card)
export const isQuietWhoisNick = (nick: unknown): nick is string =>
	typeof nick === "string" &&
	nick.length > 0 &&
	nick.length <= 64 &&
	!/[\s,*?!@:]/.test(nick) &&
	!nick.startsWith("#") &&
	!nick.startsWith("&");

export const markQuietWhois = (network: Network, nick: string) => {
	let list = pending.get(network);

	if (!list) {
		list = new Map();
		pending.set(network, list);
	}

	const now = Date.now();

	for (const [key, at] of list) {
		if (now - at > PENDING_MS) {
			list.delete(key);
		}
	}

	list.set(nick.toLowerCase(), now);
};

// True (and forgets it) when this WHOIS answer was asked for by the card
export const takeQuietWhois = (network: Network, nick: unknown) => {
	if (typeof nick !== "string") {
		return false;
	}

	const list = pending.get(network);
	const key = nick.toLowerCase();
	const at = list?.get(key);

	if (!list || at === undefined) {
		return false;
	}

	list.delete(key);
	return Date.now() - at <= PENDING_MS;
};

const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);

const num = (value: unknown) => {
	const n = typeof value === "number" ? value : parseInt(String(value), 10);
	return Number.isFinite(n) ? n : undefined;
};

// Copy plain fields only: the irc-framework cache object carries functions
export const pickWhois = (data: Record<string, unknown>): BeeWhoisData => {
	if (data.error) {
		return {nick: String(data.nick || ""), error: true};
	}

	return {
		nick: String(data.nick || ""),
		ident: str(data.ident),
		hostname: str(data.hostname),
		actualHostname: str(data.actual_hostname),
		realName: str(data.real_name),
		server: str(data.server),
		account: str(data.account),
		channels: str(data.channels),
		away: str(data.away),
		idle: num(data.idle),
		logon: num(data.logon),
		operator: str(data.operator),
		bot: !!data.bot,
		secure: !!data.secure,
	};
};
