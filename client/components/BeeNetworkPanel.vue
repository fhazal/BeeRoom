<template>
	<div v-if="network" class="bee-netpanel">
		<div class="bee-grp">
			<span>Channels</span>
			<button
				type="button"
				class="bee-grp-add"
				:aria-label="network.isJoinChannelShown ? 'Cancel' : 'Join a channel…'"
				:title="network.isJoinChannelShown ? 'Cancel' : 'Join a channel…'"
				:aria-expanded="network.isJoinChannelShown"
				:disabled="!network.status.connected"
				@click="toggleJoin"
			>
				<span class="bee-ico" aria-hidden="true" />
			</button>
		</div>
		<JoinChannel
			v-if="network.isJoinChannelShown"
			:network="network"
			:channel="network.channels[0]"
			@toggle-join-channel="toggleJoin"
		/>
		<Draggable
			:list="channels"
			:delay="LONG_TOUCH_DURATION"
			:delay-on-touch-only="true"
			:touch-start-threshold="10"
			draggable=".bee-ch"
			ghost-class="ui-sortable-ghost"
			drag-class="ui-sortable-dragging"
			:group="'bee-ch-' + network.uuid"
			class="bee-chlist"
			item-key="id"
			@change="onSort($event, channels)"
		>
			<template v-slot:item="{element: channel}">
				<BeeChannelRow :key="channel.id" :channel="channel" :network="network" />
			</template>
		</Draggable>
		<template v-if="queries.length">
			<div class="bee-grp"><span>Direct messages</span></div>
			<Draggable
				:list="queries"
				:delay="LONG_TOUCH_DURATION"
				:delay-on-touch-only="true"
				:touch-start-threshold="10"
				draggable=".bee-ch"
				ghost-class="ui-sortable-ghost"
				drag-class="ui-sortable-dragging"
				:group="'bee-q-' + network.uuid"
				class="bee-chlist"
				item-key="id"
				@change="onSort($event, queries)"
			>
				<template v-slot:item="{element: channel}">
					<BeeChannelRow :key="channel.id" :channel="channel" :network="network" />
				</template>
			</Draggable>
		</template>
	</div>
</template>

<script lang="ts">
import {computed, defineComponent} from "vue";
import Sortable from "sortablejs";
import Draggable from "./Draggable.vue";
import JoinChannel from "./JoinChannel.vue";
import BeeChannelRow from "./BeeChannelRow.vue";
import socket from "../js/socket";
import type {ClientChan} from "../js/types";
import {useBeeShell} from "../js/helpers/useBeeShell";
import {beeChannelGroup, beeGroupOrder, beeQueryGroup} from "../js/helpers/beeShell";

// Bee shell sidebar body: the rooms of the one network picked in the rail,
// split into Channels and Direct messages. Both lists can be dragged to sort
// them (long press on touch), like the classic channel list.
export default defineComponent({
	name: "BeeNetworkPanel",
	components: {Draggable, JoinChannel, BeeChannelRow},
	setup() {
		const LONG_TOUCH_DURATION = 500;
		const {shownNetwork: network} = useBeeShell();
		const channels = computed(() => beeChannelGroup(network.value?.channels || []));
		const queries = computed(() => beeQueryGroup(network.value?.channels || []));

		const toggleJoin = () => {
			if (network.value) {
				network.value.isJoinChannelShown = !network.value.isJoinChannelShown;
			}
		};

		const onSort = (e: Sortable.SortableEvent, group: ClientChan[]) => {
			const net = network.value;
			const oldIndex = e.oldDraggableIndex ?? e.oldIndex;
			const newIndex = e.newDraggableIndex ?? e.newIndex;

			if (!net || oldIndex === undefined || newIndex === undefined) {
				return;
			}

			const order = beeGroupOrder(
				net.channels.map((c) => c.id),
				group.map((c) => c.id),
				oldIndex,
				newIndex
			);

			if (!order) {
				return;
			}

			const byId = new Map(net.channels.map((c) => [c.id, c]));
			net.channels.splice(0, net.channels.length, ...order.map((id) => byId.get(id)!));

			socket.emit("sort:channels", {network: net.uuid, order});
		};

		return {network, channels, queries, LONG_TOUCH_DURATION, toggleJoin, onSort};
	},
});
</script>
