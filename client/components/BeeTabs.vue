<template>
	<nav class="bee-tabs" aria-label="Chat sections">
		<button
			type="button"
			:class="['bee-tab', 'bee-tab-rooms', {on: tab === 'rooms'}]"
			:aria-pressed="tab === 'rooms'"
			@click="show('rooms')"
		>
			<span class="bee-ico" aria-hidden="true" />
			<span class="bee-tab-label">Rooms</span>
			<b v-if="badge" :class="['bee-tab-badge', {mention: unread.mention}]">{{ badge }}</b>
		</button>
		<button
			type="button"
			:class="['bee-tab', 'bee-tab-chat', {on: tab === 'chat'}]"
			:aria-pressed="tab === 'chat'"
			@click="show('chat')"
		>
			<span class="bee-ico" aria-hidden="true" />
			<span class="bee-tab-label">Chat</span>
		</button>
		<button
			type="button"
			:class="['bee-tab', 'bee-tab-people', {on: tab === 'people'}]"
			:aria-pressed="tab === 'people'"
			:disabled="!hasPeople"
			@click="show('people')"
		>
			<span class="bee-ico" aria-hidden="true" />
			<span class="bee-tab-label">People</span>
		</button>
	</nav>
</template>

<script lang="ts">
import {computed, defineComponent, PropType} from "vue";
import type {ClientChan} from "../js/types";
import {useStore} from "../js/store";
import {ChanType} from "../../shared/types/chan";
import {BeeTab, beeActiveTab, beeBadgeText, beeOtherUnread} from "../js/helpers/beeTabs";

// Bee themes: ROOMS / CHAT / PEOPLE tabs under the composer. Hidden by default; a
// theme shows them on phones (bajubesi.css). They drive the same rooms list and
// people drawer as the header buttons and the swipes.
export default defineComponent({
	name: "BeeTabs",
	props: {
		channel: {type: Object as PropType<ClientChan>, required: true},
	},
	setup(props) {
		const store = useStore();

		const tab = computed(() => beeActiveTab(store.state.sidebarOpen, store.state.userlistOpen));
		const hasPeople = computed(() => props.channel.type === ChanType.CHANNEL);
		const unread = computed(() => beeOtherUnread(store.state.networks, props.channel.id));
		const badge = computed(() => beeBadgeText(unread.value.count));

		const show = (next: BeeTab) => {
			store.commit("sidebarOpen", next === "rooms");
			store.commit("userlistOpen", next === "people");
		};

		return {tab, hasPeople, unread, badge, show};
	},
});
</script>
