<template>
	<div
		ref="card"
		class="bee-card"
		role="dialog"
		:aria-label="'About ' + user.nick"
		:style="{top: top + 'px'}"
	>
		<div class="bee-card-banner" aria-hidden="true" />
		<div class="bee-card-body">
			<span class="bee-avatar bee-card-av" aria-hidden="true"
				><span class="bee-hex" :style="{background: hex}">{{ initial }}</span
				><i v-if="!service" :class="['bee-dot', {away: isAway}]"
			/></span>
			<h4 class="bee-card-nick">
				<span class="bee-card-name">{{ user.nick }}</span>
				<span v-if="rankTag" :class="['bee-rk', 'bee-rk-' + rankKey]">{{ rankTag }}</span>
				<span v-if="chip" class="bee-flag">{{ chip }}</span>
			</h4>
			<div class="bee-card-acc">
				<template v-if="account">
					<span class="bee-ico bee-card-check" aria-hidden="true" />Signed in as
					<b>{{ account }}</b>
				</template>
				<template v-else-if="loading">Looking up…</template>
				<template v-else-if="gone">Not on the network now</template>
			</div>
			<dl v-if="rows.length" class="bee-card-facts">
				<template v-for="row in rows" :key="row.label">
					<dt>{{ row.label }}</dt>
					<dd>{{ row.value }}</dd>
				</template>
			</dl>
			<div class="bee-card-btns">
				<button type="button" class="bee-card-btn primary" @click="message">Message</button>
				<button type="button" class="bee-card-btn" @click="mention">Mention</button>
				<button
					type="button"
					class="bee-card-btn bee-card-more"
					aria-label="More actions"
					@click="more"
				>
					<span class="bee-ico" aria-hidden="true" />
				</button>
			</div>
		</div>
	</div>
</template>

<script lang="ts">
import {
	computed,
	defineComponent,
	nextTick,
	onBeforeUnmount,
	onMounted,
	PropType,
	ref,
	watch,
} from "vue";
import {ChanState, ChanType} from "../../shared/types/chan";
import type {ClientChan, ClientNetwork, ClientUser} from "../js/types";
import eventbus from "../js/eventbus";
import {useStore} from "../js/store";
import {generateUserContextMenu} from "../js/helpers/contextMenu";
import {beeWhoisEntry, requestBeeWhois} from "../js/helpers/beeWhois";
import {
	beeHexBackground,
	beeIdleText,
	beeInitial,
	beePeopleGroupKey,
	beeRankTag,
	isBeeAway,
	isBeeService,
} from "../js/helpers/beeTheme";

// Profile card next to the people list (WHOIS made friendly): account, host,
// real name, shared rooms, idle, and Message / Mention / more actions.
export default defineComponent({
	name: "BeeProfileCard",
	props: {
		user: {type: Object as PropType<ClientUser>, required: true},
		channel: {type: Object as PropType<ClientChan>, required: true},
		network: {type: Object as PropType<ClientNetwork>, required: true},
		// Wanted top edge (the clicked row), inside the people list
		anchor: {type: Number, default: 0},
	},
	emits: ["close"],
	setup(props, {emit}) {
		const store = useStore();
		const card = ref<HTMLDivElement>();
		const top = ref(props.anchor);
		let resizer: ResizeObserver | undefined;

		const mode = computed(() => props.user.modes[0] || "");
		const rankKey = computed(() => beePeopleGroupKey(mode.value));
		const rankTag = computed(() => beeRankTag(mode.value));
		const hex = computed(() =>
			beeHexBackground(props.user.nick, store.state.settings.coloredNicks)
		);
		const initial = computed(() => beeInitial(props.user.nick));
		const service = computed(() => isBeeService(props.user.nick));

		const entry = computed(() => beeWhoisEntry(props.network.uuid, props.user.nick));
		const loading = computed(() => !!entry.value?.loading && !entry.value.data);
		const gone = computed(() => !!entry.value?.data?.error);
		const whois = computed(() =>
			entry.value?.data && !entry.value.data.error ? entry.value.data : null
		);

		const chip = computed(() => {
			if (service.value) {
				return "SERVICE";
			}

			return props.user.bot || whois.value?.bot ? "BOT" : "";
		});

		// The WHO sent on join already knows these, before the WHOIS is back
		const isAway = computed(() => isBeeAway(props.user));
		const account = computed(() => whois.value?.account || props.user.account || "");

		// Rooms we are in too: from the WHOIS channel list when it came back,
		// otherwise from the user lists this client already has
		const shared = computed(() => {
			const ours = props.network.channels.filter(
				(c) => c.type === ChanType.CHANNEL && c.state === ChanState.JOINED
			);
			const listed = whois.value?.channels;

			if (listed) {
				const theirs = new Set(
					listed
						.split(" ")
						.filter(Boolean)
						.map((name) => name.replace(/^[~&!@%+]+/, "").toLowerCase())
				);
				return ours.filter((c) => theirs.has(c.name.toLowerCase())).map((c) => c.name);
			}

			const nick = props.user.nick.toLowerCase();
			return ours
				.filter((c) => c.users.some((u) => u.nick.toLowerCase() === nick))
				.map((c) => c.name);
		});

		const rows = computed(() => {
			const list: {label: string; value: string}[] = [];
			const data = whois.value;

			if (props.user.away) {
				list.push({label: "Away", value: props.user.away});
			}

			if (data?.hostname) {
				list.push({label: "Host", value: data.hostname});
			}

			if (data?.realName) {
				list.push({label: "Real name", value: data.realName});
			}

			if (shared.value.length) {
				list.push({label: "Shared", value: shared.value.join(" ")});
			}

			const idle = beeIdleText(data?.idle);

			if (idle) {
				list.push({label: "Idle", value: idle});
			}

			return list;
		});

		// Keep the card inside the people list: start at the clicked row, move
		// up when it would run past the bottom
		const place = () => {
			const el = card.value;
			const parent = el?.offsetParent as HTMLElement | null;

			if (!el || !parent) {
				top.value = props.anchor;
				return;
			}

			const room = parent.clientHeight - el.offsetHeight - 8;
			top.value = Math.max(8, Math.min(props.anchor, room));
		};

		watch(
			() => props.anchor,
			() => void nextTick(place)
		);

		watch(
			() => props.user.nick,
			(nick) => requestBeeWhois(props.channel.id, props.network.uuid, nick),
			{immediate: true}
		);

		const message = () => {
			const items = generateUserContextMenu(store, props.channel, props.network, props.user);
			const query = items.find((item) => "class" in item && item.class === "action-query");

			if (query && "action" in query) {
				query.action();
			}

			emit("close");
		};

		const mention = () => {
			const text = props.channel.pendingMessage || "";
			const nick = props.user.nick;

			if (!text) {
				props.channel.pendingMessage = nick + (store.state.settings.nickPostfix || " ");
			} else {
				props.channel.pendingMessage = text + (/\s$/.test(text) ? "" : " ") + nick + " ";
			}

			emit("close");
			void nextTick(() => document.getElementById("input")?.focus());
		};

		const more = (event: MouseEvent) => {
			eventbus.emit("contextmenu:user", {event, user: props.user});
		};

		const onPointerDown = (event: Event) => {
			const target = event.target as Node | null;

			// Clicks on the card, or on a row (the row toggles the card itself)
			if (
				!target ||
				card.value?.contains(target) ||
				(target instanceof Element && target.closest(".bee-person"))
			) {
				return;
			}

			emit("close");
		};

		const onEscape = () => emit("close");

		onMounted(() => {
			document.addEventListener("mousedown", onPointerDown, true);
			document.addEventListener("touchstart", onPointerDown, true);
			eventbus.on("escapekey", onEscape);
			place();

			if (typeof ResizeObserver !== "undefined" && card.value) {
				resizer = new ResizeObserver(() => place());
				resizer.observe(card.value);
			}
		});

		onBeforeUnmount(() => {
			document.removeEventListener("mousedown", onPointerDown, true);
			document.removeEventListener("touchstart", onPointerDown, true);
			eventbus.off("escapekey", onEscape);
			resizer?.disconnect();
		});

		return {
			card,
			top,
			rankKey,
			rankTag,
			hex,
			initial,
			service,
			loading,
			gone,
			whois,
			chip,
			isAway,
			account,
			rows,
			message,
			mention,
			more,
		};
	},
});
</script>
