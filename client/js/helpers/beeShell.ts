// BeeRoom shell (network rail + per-network sidebar) helpers. Pure functions
// only, so they can be tested without the store; the Bee* components use them.
import {ChanState, ChanType} from "../../../shared/types/chan";
import type {SharedBeeNetInfo} from "../../../shared/types/network";
import roundBadgeNumber from "./roundBadgeNumber";

type BeeWindow = {
	id: number;
	type: ChanType;
	unread: number;
	highlight: number;
	muted: boolean;
	state?: ChanState;
};

type BeeNet = {
	uuid: string;
	nick: string;
	channels: BeeWindow[];
	status: {connected: boolean; secure: boolean};
	bee?: SharedBeeNetInfo;
};

const firstChar = (word: string) => Array.from(word)[0] || "";

// Two letters for a network hex: "SKINTERNET" -> "SK", "BajuBesi" -> "BB",
// "Libera.Chat" -> "LC", "BeeIRCd local" -> "BL"
export const beeNetInitials = (name: string) => {
	const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

	if (words.length >= 2) {
		return (firstChar(words[0]) + firstChar(words[1])).toUpperCase();
	}

	const word = words[0] || "";
	const humps = word.split(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})/u);

	if (humps.length >= 2) {
		return (firstChar(humps[0]) + firstChar(humps[1])).toUpperCase();
	}

	return Array.from(word).slice(0, 2).join("").toUpperCase() || "?";
};

// Windows in the Channels group and the Direct messages group, in list order
export const beeChannelGroup = <T extends BeeWindow>(channels: T[]) =>
	channels.filter((c) => c.type === ChanType.CHANNEL || c.type === ChanType.SPECIAL);

export const beeQueryGroup = <T extends BeeWindow>(channels: T[]) =>
	channels.filter((c) => c.type === ChanType.QUERY);

// The badge on a network hex in the rail: unread messages in windows that are
// not muted, plus mentions in the server window. Empty when there is nothing.
export const beeRailBadge = (network: BeeNet) => {
	let count = 0;

	for (const chan of network.channels) {
		if (chan.muted) {
			continue;
		}

		count += chan.type === ChanType.LOBBY ? chan.highlight : chan.unread;
	}

	return count > 0 ? roundBadgeNumber(count) : "";
};

export type BeeRowBadge = {
	kind: "none" | "unread" | "mention" | "muted";
	text: string;
};

// The badge on a channel or DM row. Muted windows show the bell only. In a
// channel a mention wins ("@ 2"); a DM is always to you, so it shows a count.
export const beeRowBadge = (chan: BeeWindow): BeeRowBadge => {
	if (chan.muted) {
		return {kind: "muted", text: ""};
	}

	if (chan.type === ChanType.QUERY) {
		const count = Math.max(chan.unread, chan.highlight);
		return count > 0
			? {kind: "unread", text: roundBadgeNumber(count)}
			: {kind: "none", text: ""};
	}

	if (chan.highlight > 0) {
		return {kind: "mention", text: `@ ${roundBadgeNumber(chan.highlight)}`};
	}

	if (chan.unread > 0) {
		return {kind: "unread", text: roundBadgeNumber(chan.unread)};
	}

	return {kind: "none", text: ""};
};

// Words for screen readers, like the upstream channel list says them
export const beeRowLabel = (name: string, badge: BeeRowBadge) => {
	if (badge.kind === "muted") {
		return `${name} (muted)`;
	}

	if (badge.kind === "mention") {
		return `${name} (${badge.text.slice(2)} mentions)`;
	}

	if (badge.kind === "unread") {
		return `${name} (${badge.text} unread)`;
	}

	return name;
};

// A channel row shows its prefix ("#", "&") dim in front of the name; other
// windows (channel list, ignore list) get no prefix.
export const beeRowName = (chan: {type: ChanType; name: string}) => {
	if (chan.type !== ChanType.CHANNEL) {
		return {prefix: "", name: chan.name};
	}

	const prefix = /^[#&+!]/.test(chan.name) ? chan.name[0] : "";
	return {prefix: prefix || "#", name: prefix ? chan.name.slice(1) : chan.name};
};

export const beeLagText = (lag: number | null | undefined) => {
	if (typeof lag !== "number" || !isFinite(lag) || lag < 0) {
		return "";
	}

	if (lag < 1000) {
		return `${Math.round(lag)} ms`;
	}

	return `${(lag / 1000).toFixed(1)} s`;
};

export type BeeSecurity = "tls" | "tls-unverified" | "local" | "plain";

export const beeSecurity = (network: BeeNet): BeeSecurity => {
	const tls = !!network.bee?.tls;

	if (tls) {
		return network.status.secure ? "tls" : "tls-unverified";
	}

	return network.status.secure ? "local" : "plain";
};

const securityText: Record<BeeSecurity, string> = {
	tls: "TLS",
	"tls-unverified": "TLS, not verified",
	local: "Local",
	plain: "Not encrypted",
};

// The small line under the network name: "irc.example.org · TLS · 18 ms"
export const beeNetHeadLine = (network: BeeNet) => {
	if (!network.status.connected) {
		return "Disconnected";
	}

	return [
		network.bee?.server || "",
		securityText[beeSecurity(network)],
		beeLagText(network.bee?.lag),
	]
		.filter(Boolean)
		.join(" · ");
};

// The small line under our nick: "identified · +iwx"
export const beeMeLine = (network: BeeNet) => {
	if (!network.status.connected) {
		return "disconnected";
	}

	const account = network.bee?.account;
	let line = "not identified";

	if (account) {
		line =
			account.toLowerCase() === network.nick.toLowerCase()
				? "identified"
				: `identified as ${account}`;
	}

	const modes = network.bee?.modes;
	return modes ? `${line} · +${modes}` : line;
};

// Which window to open when a network is picked in the rail: the one used
// last on that network when it is still there, else its server window.
export const beePickWindow = <T extends BeeWindow>(
	network: {channels: T[]},
	lastId: number | undefined
): T | undefined =>
	(lastId !== undefined && network.channels.find((c) => c.id === lastId)) || network.channels[0];

// After a drag inside one group, the network's full window order: the group's
// windows take the group's slots in their new order, everything else stays put.
export const beeGroupOrder = (
	allIds: number[],
	groupIds: number[],
	oldIndex: number,
	newIndex: number
) => {
	if (
		oldIndex === newIndex ||
		oldIndex < 0 ||
		newIndex < 0 ||
		oldIndex >= groupIds.length ||
		newIndex >= groupIds.length
	) {
		return null;
	}

	const moved = groupIds.slice();
	moved.splice(newIndex, 0, moved.splice(oldIndex, 1)[0]);

	const inGroup = new Set(groupIds);
	let next = 0;

	return allIds.map((id) => (inGroup.has(id) ? moved[next++] : id));
};

// The "Jump to…" shortcut as Mousetrap's "mod+k" means it: Cmd on Apple, Ctrl elsewhere
export const beeJumpKey = (platform: string) =>
	/Mac|iPhone|iPad|iPod/i.test(platform) ? "⌘ K" : "Ctrl K";
