// BeeRoom "Hive Talk" helpers. The Bee themes (bee, bee-day, bee-night, bajubesi) get
// grouped messages, hex avatars, rank tags and a welcome card; every other
// theme keeps The Lounge's classic layout (nothing extra is rendered).
import {computed} from "vue";
import {useStore} from "../store";
import colorClass from "./colorClass";

export const isBeeThemeName = (name?: string) => !!name && /^(bee(-|$)|bajubesi$)/.test(name);

export const useBeeTheme = () => {
	const store = useStore();
	return computed(() => isBeeThemeName(store.state.settings.theme));
};

// Background for a hex avatar: one of the 8 Bee hex colours, picked the same
// way the nick colour is (color-1..32 folds onto 1..8), or honey when nick
// colours are turned off.
export const beeHexBackground = (nick: string, colored: boolean) => {
	if (!colored) {
		return "var(--bee-yellow)";
	}

	const n = parseInt(colorClass(nick).slice(6), 10);
	return `var(--bee-hex${((n - 1) % 8) + 1})`;
};

export const beeInitial = (nick: string) => {
	const first = Array.from(nick.replace(/^[^\p{L}\p{N}]+/u, "") || nick)[0] || "?";
	return first.toUpperCase();
};

const ranks: Record<string, string> = {
	"~": "OWNER",
	"&": "ADMIN",
	"!": "ADMIN",
	"@": "OP",
	"%": "HALFOP",
	"+": "VOICE",
};

export const beeRank = (mode?: string) => (mode && ranks[mode]) || "";

// Grouping window: lines from the same person within this time stack together.
export const BEE_GROUP_MS = 5 * 60 * 1000;

// People list (right column): rank groups in IRC order, top rank first.
// Admin covers both "&" and "!" prefixes; anything unknown counts as a member.
export type BeePeopleGroup = {
	key: string;
	symbol: string;
	label: string;
	modes: string[];
};

export const BEE_PEOPLE_GROUPS: BeePeopleGroup[] = [
	{key: "owner", symbol: "~", label: "Owner", modes: ["~"]},
	{key: "admin", symbol: "&", label: "Admin", modes: ["&", "!"]},
	{key: "op", symbol: "@", label: "Operators", modes: ["@"]},
	{key: "halfop", symbol: "%", label: "Halfop", modes: ["%"]},
	{key: "voice", symbol: "+", label: "Voice", modes: ["+"]},
	{key: "member", symbol: "", label: "Members", modes: []},
];

export const beePeopleGroupKey = (mode?: string) =>
	BEE_PEOPLE_GROUPS.find((group) => mode && group.modes.includes(mode))?.key || "member";

// Splits people into the rank groups (empty groups left out), A-Z inside each.
// Items can be users or anything that carries one (pass userOf then).
type BeePerson = {nick: string; modes: string[]};

export const beeGroupPeople = <T>(
	items: T[],
	userOf: (item: T) => BeePerson = (item) => item as unknown as BeePerson
) => {
	const buckets = new Map<string, T[]>();

	for (const item of items) {
		const key = beePeopleGroupKey(userOf(item).modes[0]);
		const list = buckets.get(key);

		if (list) {
			list.push(item);
		} else {
			buckets.set(key, [item]);
		}
	}

	return BEE_PEOPLE_GROUPS.filter((group) => buckets.has(group.key)).map((group) => {
		const list = buckets
			.get(group.key)!
			.sort((a, b) =>
				userOf(a).nick.toLowerCase().localeCompare(userOf(b).nick.toLowerCase())
			);

		// Admin is "&" or "!" depending on the network: show the one in use
		const symbol = group.modes.length > 1 ? userOf(list[0]).modes[0] : group.symbol;
		return {...group, symbol, users: list};
	});
};

// Network service nicks get a SERVICE chip in the people list
const services = new Set([
	"alis",
	"botserv",
	"chanserv",
	"global",
	"groupserv",
	"helpserv",
	"histserv",
	"hostserv",
	"infoserv",
	"memoserv",
	"nickserv",
	"operserv",
	"saslserv",
	"statserv",
]);

export const isBeeService = (nick: string) => services.has(nick.toLowerCase());

// Away from away-notify (with a reason) or from WHO on join (G flag, no reason)
export const isBeeAway = (user: {away?: string; gone?: boolean}) => !!user.away || !!user.gone;

// Rank tag on the profile card ("@op", "~owner")
const rankTags: Record<string, string> = {
	owner: "owner",
	admin: "admin",
	op: "op",
	halfop: "halfop",
	voice: "voice",
};

export const beeRankTag = (mode?: string) => {
	const key = beePeopleGroupKey(mode);
	return rankTags[key] ? (mode || "") + rankTags[key] : "";
};

// "2 min", "3 h 5 min", "4 d": idle time from a WHOIS answer (seconds)
export const beeIdleText = (seconds?: number) => {
	if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
		return "";
	}

	if (seconds < 60) {
		return "just now";
	}

	const minutes = Math.floor(seconds / 60);

	if (minutes < 60) {
		return minutes + " min";
	}

	const hours = Math.floor(minutes / 60);

	if (hours < 24) {
		return hours + " h" + (minutes % 60 ? " " + (minutes % 60) + " min" : "");
	}

	return Math.floor(hours / 24) + " d";
};
