// BeeRoom shell: small facts about our own connection for the network header
// (server name, TLS, lag) and the "me" footer (services account, user modes).
// Kept per network in memory only; nothing is stored or logged.
import type Network from "../models/network";
import type {SharedBeeNetInfo} from "../../shared/types/network";
import {beeWebPushVapid} from "./beeWebPush";

type BeeNetState = {
	lag: number | null;
	account: string | null;
	modes: Set<string>;
};

const MAX_LAG_MS = 10 * 60 * 1000;
const states = new WeakMap<Network, BeeNetState>();

export const getBeeNetState = (network: Network): BeeNetState => {
	let state = states.get(network);

	if (!state) {
		state = {lag: null, account: null, modes: new Set()};
		states.set(network, state);
	}

	return state;
};

// Our PINGs carry Date.now(); the PONG echoes it back. Anything else (a PONG
// for someone else's token, a clock jump) gives no lag.
export const parseBeePong = (message: unknown, now: number): number | null => {
	if (typeof message !== "string" || !/^\d{10,16}$/.test(message)) {
		return null;
	}

	const lag = now - Number(message);

	if (lag < 0 || lag >= MAX_LAG_MS) {
		return null;
	}

	return lag;
};

// Applies a mode string like "+iw-x" to a set of user modes
export const applyBeeModes = (modes: Set<string>, raw: unknown) => {
	if (typeof raw !== "string") {
		return;
	}

	let adding = true;

	for (const char of raw) {
		if (char === "+") {
			adding = true;
		} else if (char === "-") {
			adding = false;
		} else if (/^[a-zA-Z]$/.test(char)) {
			if (adding) {
				modes.add(char);
			} else {
				modes.delete(char);
			}
		}
	}
};

export const getBeeNetInfo = (network: Network): SharedBeeNetInfo => {
	const state = getBeeNetState(network);
	const ircNetwork = network.irc?.network as {server?: unknown} | undefined;
	const server = typeof ircNetwork?.server === "string" ? ircNetwork.server : "";

	return {
		server: server.slice(0, 255),
		tls: !!network.tls,
		lag: state.lag,
		account: state.account,
		modes: [...state.modes].sort().join(""),
		webpush: beeWebPushVapid(network),
	};
};
