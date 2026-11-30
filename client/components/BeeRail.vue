<template>
	<nav class="bee-rail" aria-label="Networks">
		<Draggable
			:list="store.state.networks"
			:delay="LONG_TOUCH_DURATION"
			:delay-on-touch-only="true"
			:touch-start-threshold="10"
			draggable=".bee-net"
			ghost-class="ui-sortable-ghost"
			drag-class="ui-sortable-dragging"
			group="bee-networks"
			class="bee-rail-nets"
			item-key="uuid"
			@change="onSort"
		>
			<template v-slot:item="{element: network}">
				<button
					:key="network.uuid"
					type="button"
					:class="[
						'bee-net',
						{
							on: network === shown,
							unread: !!badge(network),
							off: !network.status.connected,
						},
					]"
					:aria-label="label(network)"
					:aria-current="network === shown ? 'true' : undefined"
					:title="network.name"
					@click="showNetwork(network)"
					@contextmenu.prevent="openMenu($event, network)"
				>
					<img
						v-if="network === shown"
						class="bee-net-logo"
						src="img/logo-transparent-bg.svg"
						alt=""
					/>
					<span v-else class="bee-net-hex" aria-hidden="true">{{
						initials(network.name)
					}}</span>
					<span v-if="network !== shown && badge(network)" class="bee-net-badge">{{
						badge(network)
					}}</span>
				</button>
			</template>
		</Draggable>
		<router-link
			v-if="canConnect"
			to="/connect"
			class="bee-rail-btn bee-rail-add"
			active-class="active"
			aria-label="Connect to network"
			title="Connect to network"
			><span class="bee-ico" aria-hidden="true"
		/></router-link>
		<hr />
		<button
			type="button"
			class="bee-rail-btn bee-rail-mentions"
			aria-label="Mentions"
			title="Mentions"
			@click="toggleMentions"
		>
			<span class="bee-ico" aria-hidden="true" />
		</button>
		<span class="bee-rail-space" />
		<router-link
			to="/settings"
			class="bee-rail-btn bee-rail-settings"
			active-class="active"
			aria-label="Settings"
			title="Settings"
			><span class="bee-ico" aria-hidden="true"
		/></router-link>
	</nav>
</template>

<script lang="ts">
import {computed, defineComponent} from "vue";
import Sortable from "sortablejs";
import Draggable from "./Draggable.vue";
import eventbus from "../js/eventbus";
import socket from "../js/socket";
import {useStore} from "../js/store";
import type {ClientNetwork} from "../js/types";
import {useBeeShell} from "../js/helpers/useBeeShell";
import {beeNetInitials, beeRailBadge} from "../js/helpers/beeShell";

// Bee shell network rail (far left): one hex per network, the shown one as
// the BeeRoom mark with a honey bar, a red badge for unread rooms elsewhere.
// Then connect, Mentions and Settings. Drag a hex to sort networks.
export default defineComponent({
	name: "BeeRail",
	components: {Draggable},
	setup() {
		const LONG_TOUCH_DURATION = 500;
		const store = useStore();
		const {shownNetwork: shown, showNetwork} = useBeeShell();

		const canConnect = computed(
			() =>
				!(
					store.state.serverConfiguration?.lockNetwork &&
					store.state.serverConfiguration?.public
				)
		);

		const badge = (network: ClientNetwork) => beeRailBadge(network);
		const initials = (name: string) => beeNetInitials(name);

		const label = (network: ClientNetwork) => {
			const count = beeRailBadge(network);
			const state = network.status.connected ? "" : ", disconnected";
			return `${network.name}${state}${count ? ` (${count} unread)` : ""}`;
		};

		const openMenu = (event: MouseEvent, network: ClientNetwork) => {
			eventbus.emit("contextmenu:channel", {event, channel: network.channels[0], network});
		};

		const toggleMentions = () => {
			eventbus.emit("mentions:toggle");
		};

		const onSort = (e: Sortable.SortableEvent) => {
			const oldIndex = e.oldDraggableIndex ?? e.oldIndex;
			const newIndex = e.newDraggableIndex ?? e.newIndex;

			if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) {
				return;
			}

			const networks = store.state.networks;
			networks.splice(newIndex, 0, networks.splice(oldIndex, 1)[0]);
			socket.emit("sort:networks", {order: networks.map((n) => n.uuid)});
		};

		return {
			store,
			shown,
			LONG_TOUCH_DURATION,
			canConnect,
			badge,
			initials,
			label,
			showNetwork,
			openMenu,
			toggleMentions,
			onSort,
		};
	},
});
</script>
