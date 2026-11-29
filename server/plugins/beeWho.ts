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

			if (user && applyBeeWho(user, member)) {
				changed = true;
			}
		}

		if (changed) {
			onChange(chan);
		}
	});
};
