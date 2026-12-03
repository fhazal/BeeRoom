// BeeRoom chat (Bee themes only): header mode chips, the Bubbles / IRC lines
// view, local pins and the rank symbol in front of a nick.
import {computed, reactive, ref} from "vue";
import storage from "../localStorage";
import {useStore} from "../store";
import {beePeopleGroupKey, isBeeThemeName} from "./beeTheme";
import {beeShortText, beeWelcomeKey} from "./beeMessage";
import {ChanType} from "../../../shared/types/chan";
import type {ClientChan, ClientMessage, ClientNetwork} from "../types";

// ---------- Mode chips ----------
export type BeeModeChip = {key: string; label: string; title: string; lock?: boolean};

const MODE_TITLES: Record<string, string> = {
	n: "No messages from outside the room",
	t: "Only operators can change the topic",
	m: "Moderated: only voiced people can talk",
	i: "Invite only",
	s: "Secret: not shown in the room list",
	p: "Private",
	l: "Limited number of people",
	c: "No colours",
	C: "No CTCPs",
};

// "kmnt" -> [+nt] [+m] [lock]. n and t share one chip; the key is never shown.
export const beeModeChips = (modes?: string): BeeModeChip[] => {
	const letters = Array.from(new Set((modes || "").replace(/[^A-Za-z]/g, "").split("")));
	const chips: BeeModeChip[] = [];
	const nt = ["n", "t"].filter((c) => letters.includes(c));

	if (nt.length) {
		chips.push({
			key: "nt",
			label: "+" + nt.join(""),
			title: nt.map((c) => MODE_TITLES[c]).join(" · "),
		});
	}

	for (const c of letters.filter((l) => !"ntk".includes(l)).sort()) {
		chips.push({key: c, label: "+" + c, title: MODE_TITLES[c] || "Channel mode +" + c});
	}

	if (letters.includes("k")) {
		chips.push({key: "k", label: "+k", title: "Key needed to join", lock: true});
	}

	return chips;
};

// ---------- Bubbles / IRC lines ----------
export type BeeView = "bubbles" | "lines";

// The user's pick wins; without one, Bee Night talks in bubbles and Bee Day in
// IRC lines; Skinhead and BajuBesi (its flat "Arena" lines) use the first view in
// both their looks. "Bee" follows its own light or dark look.
export const beeViewFor = (setting: string, theme: string, light: boolean): BeeView => {
	if (setting === "bubbles" || setting === "lines") {
		return setting;
	}

	if (theme === "bee-day") {
		return "lines";
	}

	if (
		theme === "bee-night" ||
		theme === "bee-glass" ||
		theme === "skinhead" ||
		theme === "bajubesi"
	) {
		return "bubbles";
	}

	// BeeIRCd: IRC lines in both looks, like the site's own chat window
	if (theme === "beeircd") {
		return "lines";
	}

	return light ? "lines" : "bubbles";
};

// Light or dark right now: the device, or what a BajuBesi framing page forced
// with data-scheme on <html>.
const beeLight = ref(false);
let watchingScheme = false;

const readScheme = () => {
	const forced = document.documentElement.dataset.scheme;
	beeLight.value =
		forced === "light" ||
		(forced !== "dark" && window.matchMedia("(prefers-color-scheme: light)").matches);
};

const watchScheme = () => {
	if (watchingScheme || typeof window === "undefined" || !window.matchMedia) {
		return;
	}

	watchingScheme = true;
	readScheme();
	window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", readScheme);
	new MutationObserver(readScheme).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["data-scheme"],
	});
};

export const useBeeView = () => {
	const store = useStore();
	watchScheme();

	return computed(() => {
		const theme = store.state.settings.theme as string;

		if (!isBeeThemeName(theme)) {
			return "";
		}

		return beeViewFor(store.state.settings.beeView as string, theme, beeLight.value);
	});
};

// ---------- Rank symbol in front of a nick ----------
export const beeRankClass = (mode?: string) => {
	const key = beePeopleGroupKey(mode);
	return key === "member" ? "" : "bee-rk-" + key;
};

// ---------- Pins: kept in this browser, per room ----------
export type BeePin = {key: string; nick: string; text: string; time: number};

type PinnableMessage = {
	id?: number;
	msgid?: string;
	time: Date | string | number;
	text?: string;
	from?: {nick?: string};
};

export const BEE_PINS_MAX = 20;
const PINS_STORAGE = "bee.pins";

// A message keeps its pin across reloads by msgid, or by time and nick without one
export const beePinKey = (m: PinnableMessage) =>
	m.msgid ? "id:" + m.msgid : `t:${new Date(m.time).getTime()}|${m.from?.nick || ""}`;

export const beePinOf = (m: PinnableMessage): BeePin => ({
	key: beePinKey(m),
	nick: m.from?.nick || "",
	text: beeShortText(m.text || ""),
	time: new Date(m.time).getTime(),
});

// Pins a message (newest first) or unpins it when it is already pinned
export const beeTogglePin = (list: BeePin[], pin: BeePin, max = BEE_PINS_MAX) =>
	list.some((p) => p.key === pin.key)
		? list.filter((p) => p.key !== pin.key)
		: [pin, ...list].slice(0, max);

const readPins = (): Record<string, BeePin[]> => {
	try {
		const data: unknown = JSON.parse(storage.get(PINS_STORAGE) || "{}");
		return data && typeof data === "object" && !Array.isArray(data)
			? (data as Record<string, BeePin[]>)
			: {};
	} catch {
		return {};
	}
};

const pins = reactive<{loaded: boolean; rooms: Record<string, BeePin[]>}>({
	loaded: false,
	rooms: {},
});

const loadPins = () => {
	if (!pins.loaded) {
		pins.rooms = readPins();
		pins.loaded = true;
	}
};

export const beePinsFor = (room: string): BeePin[] => {
	loadPins();

	const list = pins.rooms[room];
	return Array.isArray(list) ? list : [];
};

export const beeSetPins = (room: string, list: BeePin[]) => {
	beePinsFor(room);

	if (list.length) {
		pins.rooms[room] = list;
	} else {
		delete pins.rooms[room];
	}

	storage.set(PINS_STORAGE, JSON.stringify(pins.rooms));
};

// The pinned bar shows or hides from the header pin button
export const beePinsShown = ref(true);

// One room's pins, live: the header button, the pinned bar and the hover bar.
// A room goes by network uuid, or by network name in public mode.
export const useBeePins = (network: () => ClientNetwork, channel: () => ClientChan | undefined) => {
	const store = useStore();
	loadPins();

	const room = computed(() => {
		const chan = channel();

		if (!chan || (chan.type !== ChanType.CHANNEL && chan.type !== ChanType.QUERY)) {
			return "";
		}

		return beeWelcomeKey(network(), chan.name, !!store.state.serverConfiguration?.public);
	});

	const list = computed(() => (room.value ? beePinsFor(room.value) : []));

	const isPinned = (message: ClientMessage) =>
		list.value.some((pin) => pin.key === beePinKey(message));

	const toggle = (message: ClientMessage) => {
		if (room.value) {
			beeSetPins(room.value, beeTogglePin(list.value, beePinOf(message)));
		}
	};

	const unpin = (key: string) => {
		beeSetPins(
			room.value,
			list.value.filter((pin) => pin.key !== key)
		);
	};

	return {room, list, isPinned, toggle, unpin};
};
