<template>
	<div v-if="network" class="bee-me" :title="`${network.nick} · ${line}`">
		<span class="bee-avatar" aria-hidden="true"
			><span class="bee-hex">{{ initial }}</span
			><i :class="['bee-dot', {away: presence === 'away', off: presence === 'off'}]"
		/></span>
		<span class="bee-me-text">
			<b>{{ network.nick }}</b>
			<small>{{ line }}</small>
		</span>
	</div>
</template>

<script lang="ts">
import {computed, defineComponent} from "vue";
import {useBeeShell} from "../js/helpers/useBeeShell";
import {beeInitial, isBeeAway} from "../js/helpers/beeTheme";
import {beeMeLine} from "../js/helpers/beeShell";

// Bee shell footer: you on the shown network. Hex avatar with a here / away /
// offline dot, your nick and "identified · +iwx".
export default defineComponent({
	name: "BeeMe",
	setup() {
		const {shownNetwork: network} = useBeeShell();
		const initial = computed(() => beeInitial(network.value?.nick || ""));
		const line = computed(() => (network.value ? beeMeLine(network.value) : ""));

		const presence = computed(() => {
			const net = network.value;

			if (!net || !net.status.connected) {
				return "off";
			}

			const nick = net.nick.toLowerCase();

			for (const chan of net.channels) {
				const me = chan.users.find((u) => u.nick.toLowerCase() === nick);

				if (me) {
					return isBeeAway(me) ? "away" : "here";
				}
			}

			return "here";
		});

		return {network, initial, line, presence};
	},
});
</script>
