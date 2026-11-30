<template>
	<!-- Bee themes: room name, mode chips and topic on one line; view switch and tools -->
	<div :class="['header', 'bee-head', {'bee-head-open': topicOpen}]">
		<SidebarToggle />
		<div class="bee-head-t">
			<div class="bee-head-name">
				<span class="title" :aria-label="'Currently open ' + channel.type">{{
					channel.name
				}}</span>
				<span
					v-for="chip in chips"
					:key="chip.key"
					:class="['bee-mode', {'bee-mode-lock': chip.lock}]"
					:title="chip.title"
					:aria-label="chip.title"
					role="img"
					><span v-if="chip.lock" class="bee-ico" aria-hidden="true"></span
					><template v-else>{{ chip.label }}</template></span
				>
			</div>
			<div v-if="channel.editTopic === true" class="topic-container">
				<input
					ref="topicInput"
					:value="channel.topic"
					class="topic-input"
					placeholder="Set channel topic"
					enterkeyhint="done"
					@keyup.enter="saveTopic"
					@keyup.esc="channel.editTopic = false"
				/>
				<span aria-label="Save topic" class="save-topic" @click="saveTopic">
					<span type="button" aria-label="Save topic"></span>
				</span>
			</div>
			<span
				v-else-if="channel.topic"
				:title="topicOpen ? '' : plainTopic"
				:class="['topic', {'bee-topic-open': topicOpen}]"
				@click="toggleTopic"
				@dblclick="editTopic"
				><ParsedMessage :network="network" :text="channel.topic"
			/></span>
		</div>
		<div
			v-if="view && channel.type !== 'special'"
			class="bee-seg"
			role="radiogroup"
			aria-label="Message style"
		>
			<button
				type="button"
				role="radio"
				:class="{on: view === 'bubbles'}"
				:aria-checked="view === 'bubbles'"
				@click="setView('bubbles')"
			>
				Bubbles
			</button>
			<button
				type="button"
				role="radio"
				:class="{on: view === 'lines'}"
				:aria-checked="view === 'lines'"
				@click="setView('lines')"
			>
				IRC lines
			</button>
		</div>
		<MessageSearchForm
			v-if="store.state.settings.searchEnabled && ['channel', 'query'].includes(channel.type)"
			:network="network"
			:channel="channel"
		/>
		<button
			v-if="pins.list.value.length"
			type="button"
			:class="['bee-pin-btn', {on: pinsShown}]"
			:aria-label="pinsShown ? 'Hide pinned messages' : 'Show pinned messages'"
			:title="pinsShown ? 'Hide pinned messages' : 'Show pinned messages'"
			:aria-pressed="pinsShown"
			@click="pinsShown = !pinsShown"
		/>
		<button
			class="mentions"
			aria-label="Open your mentions"
			title="Mentions"
			@click="openMentions"
		/>
		<button class="menu" aria-label="Open the context menu" @click="openContextMenu" />
		<span
			v-if="channel.type === 'channel'"
			class="rt-tooltip tooltipped tooltipped-w"
			aria-label="Toggle user list"
		>
			<button
				:class="['rt', {on: store.state.userlistOpen}]"
				aria-label="Toggle user list"
				:aria-pressed="store.state.userlistOpen"
				@click="store.commit('toggleUserlist')"
			/>
		</span>
	</div>
</template>

<script lang="ts">
import {computed, defineComponent, nextTick, PropType, ref, watch} from "vue";
import socket from "../js/socket";
import eventbus from "../js/eventbus";
import {useStore} from "../js/store";
import {ChanType} from "../../shared/types/chan";
import parseStyle from "../js/helpers/ircmessageparser/parseStyle";
import {BeeView, beeModeChips, beePinsShown, useBeePins, useBeeView} from "../js/helpers/beeChat";
import {useBeeSwipe} from "../js/helpers/useBeeSwipe";
import ParsedMessage from "./ParsedMessage.vue";
import MessageSearchForm from "./MessageSearchForm.vue";
import SidebarToggle from "./SidebarToggle.vue";
import type {ClientChan, ClientNetwork} from "../js/types";

export default defineComponent({
	name: "BeeChatHeader",
	components: {ParsedMessage, MessageSearchForm, SidebarToggle},
	props: {
		network: {type: Object as PropType<ClientNetwork>, required: true},
		channel: {type: Object as PropType<ClientChan>, required: true},
	},
	setup(props) {
		const store = useStore();
		const view = useBeeView();
		const topicInput = ref<HTMLInputElement | null>(null);
		const topicOpen = ref(false);

		// phones: swipe left for the people list, right to close it
		useBeeSwipe(() => props.channel.type === ChanType.CHANNEL);

		const chips = computed(() =>
			props.channel.type === ChanType.CHANNEL ? beeModeChips(props.channel.beeModes) : []
		);

		const pins = useBeePins(
			() => props.network,
			() => props.channel
		);

		const plainTopic = computed(() =>
			parseStyle(props.channel.topic || "")
				.map((fragment) => fragment.text)
				.join("")
		);

		// Saved with the other settings, so it follows the user to other devices
		const setView = (value: BeeView) => {
			void store.dispatch("settings/update", {name: "beeView", value, sync: true});
		};

		// One click shows the whole topic; links, nicks and a double click keep their own job
		const toggleTopic = (event: MouseEvent) => {
			const target = event.target as HTMLElement | null;

			if (event.detail > 1 || target?.closest("a, .user, .inline-channel")) {
				return;
			}

			topicOpen.value = !topicOpen.value;
		};

		const editTopic = () => {
			if (props.channel.type === ChanType.CHANNEL) {
				topicOpen.value = false;
				props.channel.editTopic = true;
			}
		};

		const saveTopic = () => {
			props.channel.editTopic = false;

			if (!topicInput.value) {
				return;
			}

			const newTopic = topicInput.value.value;

			if (props.channel.topic !== newTopic) {
				socket.emit("input", {target: props.channel.id, text: `/topic ${newTopic}`});
			}
		};

		const openContextMenu = (event: MouseEvent) => {
			eventbus.emit("contextmenu:channel", {
				event,
				channel: props.channel,
				network: props.network,
			});
		};

		const openMentions = (event: MouseEvent) => {
			eventbus.emit("mentions:toggle", {event});
		};

		watch(
			() => props.channel.id,
			() => {
				topicOpen.value = false;
			}
		);

		watch(
			() => props.channel.editTopic,
			(editing) => {
				if (editing) {
					void nextTick(() => topicInput.value?.focus());
				}
			},
			{immediate: true}
		);

		return {
			store,
			view,
			chips,
			pins,
			pinsShown: beePinsShown,
			topicInput,
			topicOpen,
			plainTopic,
			setView,
			toggleTopic,
			editTopic,
			saveTopic,
			openContextMenu,
			openMentions,
		};
	},
});
</script>
