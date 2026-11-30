<template>
	<!-- Bee themes: pinned messages under the header; pins stay in this browser -->
	<div v-if="pin && shown" class="bee-pinned" role="region" aria-label="Pinned messages">
		<span class="bee-ico" aria-hidden="true"></span>
		<button
			type="button"
			class="bee-pinned-text"
			:title="found ? 'Jump to the message' : 'Not in the loaded history'"
			@click="jump"
		>
			<span class="bee-pinned-label">Pinned:</span>
			<b>{{ pin.nick }}</b> {{ pin.text }}
		</button>
		<button
			v-if="pins.list.value.length > 1"
			type="button"
			class="bee-pinned-count"
			:aria-label="
				'Pinned message ' + (index + 1) + ' of ' + pins.list.value.length + ', show next'
			"
			@click="next"
		>
			{{ index + 1 }} of {{ pins.list.value.length }}
		</button>
		<button
			type="button"
			class="bee-pinned-x"
			aria-label="Unpin this message"
			title="Unpin"
			@click="pins.unpin(pin.key)"
		>
			<span class="bee-ico" aria-hidden="true"></span>
		</button>
	</div>
</template>

<script lang="ts">
import {computed, defineComponent, PropType, ref, watch} from "vue";
import {beePinKey, beePinsShown, useBeePins} from "../js/helpers/beeChat";
import {beeFlashMessage} from "../js/helpers/beeMessage";
import type {ClientChan, ClientNetwork} from "../js/types";

export default defineComponent({
	name: "BeePinned",
	props: {
		network: {type: Object as PropType<ClientNetwork>, required: true},
		channel: {type: Object as PropType<ClientChan>, required: true},
	},
	setup(props) {
		const pins = useBeePins(
			() => props.network,
			() => props.channel
		);
		const index = ref(0);

		const pin = computed(() => {
			const list = pins.list.value;
			return list.length ? list[Math.min(index.value, list.length - 1)] : undefined;
		});

		// The pinned message, when it is in the loaded history
		const found = computed(() => {
			const key = pin.value?.key;
			return key ? props.channel.messages.find((m) => beePinKey(m) === key) : undefined;
		});

		const next = () => {
			index.value = (index.value + 1) % pins.list.value.length;
		};

		const jump = () => {
			if (found.value) {
				beeFlashMessage(found.value.id);
			}
		};

		// A new room or a new pin starts at the newest
		watch(
			() => [props.channel.id, pins.list.value.length],
			() => {
				index.value = 0;
			}
		);

		return {pins, pin, index, found, shown: beePinsShown, next, jump};
	},
});
</script>
