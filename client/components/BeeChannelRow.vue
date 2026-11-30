<template>
	<div
		:class="[
			'bee-ch',
			{
				on: active,
				unread: badge.kind === 'unread' || badge.kind === 'mention',
				muted: channel.muted,
				parted: channel.type === 'channel' && channel.state === 0,
				query: isQuery,
			},
		]"
		:aria-label="label"
		:title="label"
		:data-name="channel.name"
		:data-type="channel.type"
		:data-item="channel.id"
		:aria-controls="'#chan-' + channel.id"
		:aria-selected="active"
		:style="channel.closed ? {transition: 'none', opacity: 0.4} : undefined"
		role="tab"
		@click="open"
		@contextmenu.prevent="openContextMenu"
	>
		<span v-if="isQuery" class="bee-avatar" aria-hidden="true"
			><span class="bee-hex" :style="{background: hex}">{{ initial }}</span
			><i v-if="presence" :class="['bee-dot', {away: presence === 'away'}]"
		/></span>
		<span v-else class="bee-ch-hash" aria-hidden="true">{{ split.prefix }}</span>
		<span class="bee-ch-name">{{ split.name }}</span>
		<span v-if="service" class="bee-ch-flag">SERVICE</span>
		<span v-if="badge.kind === 'muted'" class="bee-ch-mute bee-ico" aria-hidden="true" />
		<span
			v-else-if="badge.text"
			:class="['bee-ch-badge', {mention: badge.kind === 'mention'}]"
			>{{ badge.text }}</span
		>
		<button
			type="button"
			class="bee-ch-close"
			:aria-label="channel.type === 'channel' ? 'Leave' : 'Close'"
			:title="channel.type === 'channel' ? 'Leave' : 'Close'"
			@click.stop="close"
		>
			<span class="bee-ico" aria-hidden="true" />
		</button>
	</div>
</template>

<script lang="ts">
import {computed, defineComponent, PropType} from "vue";
import eventbus from "../js/eventbus";
import {useStore} from "../js/store";
import {switchToChannel} from "../js/router";
import useCloseChannel from "../js/hooks/use-close-channel";
import type {ClientChan, ClientNetwork} from "../js/types";
import {ChanType} from "../../shared/types/chan";
import {beeHexBackground, beeInitial, isBeeAway, isBeeService} from "../js/helpers/beeTheme";
import {beeRowBadge, beeRowLabel, beeRowName} from "../js/helpers/beeShell";

// One row in the Bee shell sidebar: a channel ("#", name, unread or "@ n"
// mention badge, bell when muted) or a direct message (hex avatar with a
// here/away dot when we share a room with them, SERVICE chip for services).
export default defineComponent({
	name: "BeeChannelRow",
	props: {
		channel: {type: Object as PropType<ClientChan>, required: true},
		network: {type: Object as PropType<ClientNetwork>, required: true},
	},
	setup(props) {
		const store = useStore();
		const isQuery = computed(() => props.channel.type === ChanType.QUERY);
		const active = computed(() => store.state.activeChannel?.channel === props.channel);
		const badge = computed(() => beeRowBadge(props.channel));
		const label = computed(() => beeRowLabel(props.channel.name, badge.value));
		const split = computed(() => beeRowName(props.channel));
		const service = computed(() => isQuery.value && isBeeService(props.channel.name));
		const initial = computed(() => beeInitial(props.channel.name));
		const hex = computed(() =>
			beeHexBackground(props.channel.name, store.state.settings.coloredNicks)
		);

		// Here or away, from a room we share with them; unknown otherwise
		const presence = computed(() => {
			if (!isQuery.value || service.value) {
				return "";
			}

			const nick = props.channel.name.toLowerCase();

			for (const chan of props.network.channels) {
				const user = chan.users.find((u) => u.nick.toLowerCase() === nick);

				if (user) {
					return isBeeAway(user) ? "away" : "here";
				}
			}

			return "";
		});

		const open = () => switchToChannel(props.channel);
		const close = useCloseChannel(props.channel);

		const openContextMenu = (event: MouseEvent) => {
			eventbus.emit("contextmenu:channel", {
				event,
				channel: props.channel,
				network: props.network,
			});
		};

		return {
			isQuery,
			active,
			badge,
			label,
			split,
			service,
			initial,
			hex,
			presence,
			open,
			close,
			openContextMenu,
		};
	},
});
</script>
