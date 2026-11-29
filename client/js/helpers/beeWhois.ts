// BeeRoom: WHOIS answers for the people list profile card, kept per network
// and nick. The card asks with "bee:whois"; the answer fills this cache.
import {reactive} from "vue";
import socket from "../socket";
import type {BeeWhoisData} from "../../../shared/types/beeWhois";

export type BeeWhoisEntry = {
	loading: boolean;
	at: number;
	data: BeeWhoisData | null;
};

const MAX_ENTRIES = 200;
// Ask again when the card opens after this long
const FRESH_MS = 60 * 1000;
const cache = reactive(new Map<string, BeeWhoisEntry>());

const keyOf = (network: string, nick: string) => network + " " + nick.toLowerCase();

export const beeWhoisEntry = (network: string, nick: string) => cache.get(keyOf(network, nick));

export const requestBeeWhois = (chanId: number, network: string, nick: string) => {
	const key = keyOf(network, nick);
	const entry = cache.get(key);

	if (entry && (entry.loading || Date.now() - entry.at < FRESH_MS)) {
		return;
	}

	cache.set(key, {loading: true, at: Date.now(), data: entry?.data || null});
	socket.emit("bee:whois", {target: chanId, nick});

	// Never leave the card spinning when the server does not answer
	setTimeout(() => {
		const current = cache.get(key);

		if (current?.loading) {
			current.loading = false;
		}
	}, 15 * 1000);
};

export const storeBeeWhois = (network: string, whois: BeeWhoisData) => {
	if (!whois || typeof whois.nick !== "string" || !whois.nick) {
		return;
	}

	const key = keyOf(network, whois.nick);
	cache.delete(key);
	cache.set(key, {loading: false, at: Date.now(), data: whois});

	// Drop the oldest answers once the cache is full
	while (cache.size > MAX_ENTRIES) {
		const oldest = cache.keys().next().value;

		if (oldest === undefined) {
			break;
		}

		cache.delete(oldest);
	}
};
