// BeeRoom: one WHO per channel join, so the people list knows who is away,
// signed in, a bot or an IRC operator before any profile card is opened.
// irc-framework's who() sends WHOX (with the account field) when the server
// advertises WHOX and plain WHO otherwise, queues the requests one at a time
// and parses the flags: G = away, * = IRC operator, the BOT ISUPPORT letter.
// Nothing is printed in the chat.
import type Network from "../models/network";
import type User from "../models/user";
import type Chan from "../models/chan";

export type BeeWhoMember = {
	nick?: string;
	away?: boolean;
	operator?: boolean;
	// only set by irc-framework when the server advertises BOT=<letter>
	bot?: boolean;
	// WHOX only: "" when the server says 0 (not signed in)
	account?: string;
	unparsed_flags?: string[];
};

// Copy one WHO reply line onto a list user; true when something changed
export const applyBeeWho = (user: User, member: BeeWhoMember) => {
	let changed = false;
	const away = !!member.away;

	if (away && !user.gone) {
		// WHO has no away reason; away-notify or WHOIS may add it later
		user.gone = true;
		changed = true;
	} else if (!away && (user.gone || user.away)) {
		user.gone = false;
		user.away = "";
		changed = true;
	}

	const oper = !!member.operator;

	if (user.oper !== oper) {
		user.oper = oper;
		changed = true;
	}

	// No BOT=<letter> in ISUPPORT: fall back to the common B flag
	const bot =
		typeof member.bot === "boolean"
			? member.bot
			: Array.isArray(member.unparsed_flags) && member.unparsed_flags.includes("B");

	if (user.bot !== bot) {
		user.bot = bot;
		changed = true;
	}

	// Plain WHO carries no account: keep what we have
	if (typeof member.account === "string" && user.account !== member.account) {
		user.account = member.account;
		changed = true;
	}

	return changed;
};

// users that a WHO reply already described; never asked again
const whoDone = new WeakSet<User>();

export const beeWhoChannel = (
	network: Network,
	channelName: string,
	onChange: (chan: Chan) => void
) => {
	const irc = network.irc;

	if (!irc) {
		return;
	}

	irc.who(channelName, (event: {users?: BeeWhoMember[]}) => {
		const chan = network.getChannel(channelName);

		if (!chan || !Array.isArray(event?.users)) {
			return;
		}

		let changed = false;

		for (const member of event.users) {
			const user = typeof member.nick === "string" ? chan.findUser(member.nick) : undefined;

			if (user) {
				whoDone.add(user);

				if (applyBeeWho(user, member)) {
					changed = true;
				}
			}
		}

		if (changed) {
			onChange(chan);
		}
	});
};

// ---- Late joiners -------------------------------------------------------
// People who join after us get no WHO of their own, so their BOT chip, oper
// shield and account would be missing until we rejoin. Joins are collected per
// channel and one delayed WHO is sent after the last join: a WHOX per nick when
// only a few are new, otherwise a single WHO for the channel. Caps keep a
// netjoin or mass join to at most one channel WHO.
export const LATE_WHO_DELAY_MS = 4000;
export const LATE_WHO_MAX_NICKS = 5;
// at most this many per-nick WHOs per network in each window
export const LATE_WHO_NICK_BUDGET = 10;
export const LATE_WHO_WINDOW_MS = 30000;
// one channel WHO per channel in this time
export const LATE_WHO_CHAN_COOLDOWN_MS = 30000;

type LateChan = {
	nicks: Set<string>;
	timer?: ReturnType<typeof setTimeout>;
	lastChanWho: number;
};

type LateNet = {
	chans: Map<string, LateChan>;
	windowStart: number;
	used: number;
};

const lateState = new WeakMap<Network, LateNet>();

const getLate = (network: Network) => {
	let net = lateState.get(network);

	if (!net) {
		net = {chans: new Map(), windowStart: 0, used: 0};
		lateState.set(network, net);
	}

	return net;
};

const applyReply = (
	network: Network,
	channelNames: string[],
	users: BeeWhoMember[],
	onChange: (chan: Chan) => void
) => {
	for (const name of channelNames) {
		const chan = network.getChannel(name);

		if (!chan) {
			continue;
		}

		let changed = false;

		for (const member of users) {
			const user = typeof member.nick === "string" ? chan.findUser(member.nick) : undefined;

			if (user) {
				whoDone.add(user);

				if (applyBeeWho(user, member)) {
					changed = true;
				}
			}
		}

		if (changed) {
			onChange(chan);
		}
	}
};

const flushLate = (network: Network, channelName: string, onChange: (chan: Chan) => void) => {
	const net = lateState.get(network);
	const key = channelName.toLowerCase();
	const entry = net?.chans.get(key);
	const irc = network.irc;
	const chan = network.getChannel(channelName);

	if (!net || !entry) {
		return;
	}

	entry.timer = undefined;

	// Only nicks that are still here and not described by a WHO yet
	const nicks = [...entry.nicks].filter((nick) => {
		const user = chan?.findUser(nick);
		return !!user && !whoDone.has(user);
	});
	entry.nicks.clear();

	if (!irc || !chan || nicks.length === 0) {
		return;
	}

	const now = Date.now();

	if (now - net.windowStart > LATE_WHO_WINDOW_MS) {
		net.windowStart = now;
		net.used = 0;
	}

	if (nicks.length <= LATE_WHO_MAX_NICKS && net.used + nicks.length <= LATE_WHO_NICK_BUDGET) {
		net.used += nicks.length;

		for (const nick of nicks) {
			irc.who(nick, (event: {users?: BeeWhoMember[]}) => {
				if (Array.isArray(event?.users)) {
					applyReply(network, [chan.name], event.users, onChange);
				}
			});
		}

		return;
	}

	if (now - entry.lastChanWho < LATE_WHO_CHAN_COOLDOWN_MS) {
		// A channel WHO went out a moment ago; try these nicks again after it
		for (const nick of nicks) {
			entry.nicks.add(nick);
		}

		entry.timer = setTimeout(
			() => flushLate(network, channelName, onChange),
			LATE_WHO_CHAN_COOLDOWN_MS - (now - entry.lastChanWho) + 1000
		);
		entry.timer.unref?.();

		return;
	}

	entry.lastChanWho = now;
	beeWhoChannel(network, chan.name, onChange);
};

// Call when someone else joins a channel. extended-join may already have given
// the account; bot and oper still need a WHO.
export const beeWhoLateJoin = (
	network: Network,
	chan: Chan,
	nick: string,
	onChange: (chan: Chan) => void,
	delay = LATE_WHO_DELAY_MS
) => {
	if (!network.irc) {
		return;
	}

	const net = getLate(network);
	const key = chan.name.toLowerCase();
	let entry = net.chans.get(key);

	if (!entry) {
		entry = {nicks: new Set(), lastChanWho: 0};
		net.chans.set(key, entry);
	}

	entry.nicks.add(nick);

	if (entry.timer) {
		clearTimeout(entry.timer);
	}

	entry.timer = setTimeout(() => flushLate(network, chan.name, onChange), delay);
	entry.timer.unref?.();
};

export const beeWhoForgetChannel = (network: Network, channelName: string) => {
	const net = lateState.get(network);
	const key = channelName.toLowerCase();
	const entry = net?.chans.get(key);

	if (entry?.timer) {
		clearTimeout(entry.timer);
	}

	net?.chans.delete(key);
};

export const beeWhoForgetNetwork = (network: Network) => {
	const net = lateState.get(network);

	if (!net) {
		return;
	}

	for (const entry of net.chans.values()) {
		if (entry.timer) {
			clearTimeout(entry.timer);
		}
	}

	net.chans.clear();
	lateState.delete(network);
};

// IRCv3 bot message tag (bot or draft/bot) marks the sender as a bot
export const beeBotFromTags = (tags?: Record<string, unknown>) =>
	!!tags && ("bot" in tags || "draft/bot" in tags || "+draft/bot" in tags || "+bot" in tags);
