<template>
	<div
		:class="['bee-person', {active, open, away: isAway}]"
		:data-name="user.nick"
		role="button"
		:aria-expanded="open"
		@click="$emit('pick', user, $event)"
		@contextmenu.prevent="openContextMenu"
		@mouseenter="$emit('hover', user)"
	>
		<span class="bee-avatar" aria-hidden="true"
			><span class="bee-hex" :style="{background: hex}">{{ initial }}</span
			><i v-if="!service" :class="['bee-dot', {away: isAway}]"
		/></span>
		<span class="bee-person-name">
			<span class="bee-person-nick"
				><span v-if="mode" :class="['bee-rk', 'bee-rk-' + rankKey]">{{ mode }}</span
				><span v-if="highlight" v-html="highlight" /><template v-else>{{
					user.nick
				}}</template></span
			>
			<small v-if="sub" :class="{'bee-typing-sub': typing}">{{ sub }}</small>
		</span>
		<span v-if="chip" class="bee-flag">{{ chip }}</span>
		<span v-if="ircOper" class="bee-oper" title="IRC operator"
			><span class="bee-ico" aria-hidden="true"
		/></span>
	</div>
</template>

<script lang="ts">
import {computed, defineComponent, PropType} from "vue";
import type {ClientUser} from "../js/types";
import eventbus from "../js/eventbus";
import {useStore} from "../js/store";
import {beeWhoisEntry} from "../js/helpers/beeWhois";
import {isBeeTyping} from "../js/helpers/beeTyping";
import {
	beeHexBackground,
	beeInitial,
	beePeopleGroupKey,
	isBeeAway,
	isBeeService,
} from "../js/helpers/beeTheme";

// One person in the Bee people list: hex avatar with a here/away dot, rank
// symbol, nick, a muted second line, BOT / SERVICE chip and an IRC operator
// shield. Away, account, bot and operator come from the WHO sent on join,
// and from the WHOIS once a profile card was opened.
export default defineComponent({
	name: "BeeUserRow",
	props: {
		user: {type: Object as PropType<ClientUser>, required: true},
		network: {type: String, default: ""},
		// Room id, for "typing…"
		chan: {type: Number, default: -1},
		self: Boolean,
		active: Boolean,
		open: Boolean,
		// Search result: safe HTML with the matched letters in <b>
		highlight: {type: String, default: ""},
	},
	emits: ["pick", "hover"],
	setup(props) {
		const store = useStore();
		const mode = computed(() => props.user.modes[0] || "");
		const rankKey = computed(() => beePeopleGroupKey(mode.value));
		const hex = computed(() =>
			beeHexBackground(props.user.nick, store.state.settings.coloredNicks)
		);
		const initial = computed(() => beeInitial(props.user.nick));
		const service = computed(() => isBeeService(props.user.nick));
		const isAway = computed(() => isBeeAway(props.user));
		const whois = computed(() => {
			const entry = props.network ? beeWhoisEntry(props.network, props.user.nick) : undefined;
			return entry?.data && !entry.data.error ? entry.data : null;
		});

		const typing = computed(() => props.chan >= 0 && isBeeTyping(props.chan, props.user.nick));

		const sub = computed(() => {
			if (typing.value) {
				return "typing…";
			}

			if (props.user.away) {
				return "away: " + props.user.away;
			}

			if (props.user.gone) {
				return "away";
			}

			if (props.self) {
				return "you";
			}

			return props.user.account || whois.value?.account || "";
		});

		const chip = computed(() => {
			if (service.value) {
				return "SERVICE";
			}

			return props.user.bot || whois.value?.bot ? "BOT" : "";
		});

		const ircOper = computed(
			() => !service.value && (!!props.user.oper || !!whois.value?.operator)
		);

		const openContextMenu = (event: Event) => {
			eventbus.emit("contextmenu:user", {event, user: props.user});
		};

		return {
			mode,
			rankKey,
			hex,
			initial,
			service,
			isAway,
			typing,
			sub,
			chip,
			ircOper,
			openContextMenu,
		};
	},
});
</script>
