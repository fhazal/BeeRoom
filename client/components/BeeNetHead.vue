<template>
	<div v-if="network" class="bee-nethead">
		<div class="bee-nethead-title">
			<button
				type="button"
				:class="['bee-nethead-name', {on: lobbyOpen}]"
				:title="`Open the ${network.name} server window`"
				@click="openLobby"
			>
				{{ network.name }}
			</button>
			<button
				type="button"
				class="bee-nethead-menu"
				:aria-label="`${network.name} menu`"
				:title="`${network.name} menu`"
				aria-haspopup="menu"
				@click="openMenu"
			>
				<span class="bee-ico" aria-hidden="true" />
			</button>
		</div>
		<small class="bee-nethead-line" :title="line"
			><i
				:class="['bee-nethead-dot', {off: !network.status.connected}]"
				aria-hidden="true"
			/><span
				v-if="security === 'tls' && network.status.connected"
				class="bee-nethead-lock bee-ico"
				aria-hidden="true"
			/>{{ line }}</small
		>
	</div>
</template>

<script lang="ts">
import {computed, defineComponent} from "vue";
import eventbus from "../js/eventbus";
import {useStore} from "../js/store";
import {switchToChannel} from "../js/router";
import {useBeeShell} from "../js/helpers/useBeeShell";
import {beeNetHeadLine, beeSecurity} from "../js/helpers/beeShell";

// Bee shell sidebar header: network name (opens its server window), a menu
// button (the network's context menu) and "server · TLS · 18 ms".
export default defineComponent({
	name: "BeeNetHead",
	setup() {
		const store = useStore();
		const {shownNetwork: network} = useBeeShell();
		const line = computed(() => (network.value ? beeNetHeadLine(network.value) : ""));
		const security = computed(() => (network.value ? beeSecurity(network.value) : "plain"));
		const lobbyOpen = computed(
			() =>
				!!network.value && store.state.activeChannel?.channel === network.value.channels[0]
		);

		const openLobby = () => {
			const lobby = network.value?.channels[0];

			if (lobby) {
				switchToChannel(lobby);
			}
		};

		const openMenu = (event: MouseEvent) => {
			const lobby = network.value?.channels[0];

			if (!network.value || !lobby) {
				return;
			}

			// Open the menu under the button, also when pressed from the keyboard
			const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
			const at = new MouseEvent("click", {clientX: rect.left, clientY: rect.bottom + 4});
			eventbus.emit("contextmenu:channel", {
				event: at,
				channel: lobby,
				network: network.value,
			});
		};

		return {network, line, security, lobbyOpen, openLobby, openMenu};
	},
});
</script>
