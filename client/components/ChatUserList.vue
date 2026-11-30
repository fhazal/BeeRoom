<template>
	<aside
		ref="userlist"
		:class="['userlist', {'bee-people': isBee}]"
		:aria-label="'User list for ' + channel.name"
		@mouseleave="removeHoverUser"
	>
		<div v-if="isBee" class="bee-people-head">
			<b>People</b><small>{{ channel.users.length }} · {{ beeHere }} here</small>
		</div>
		<div class="count">
			<input
				ref="input"
				:value="userSearchInput"
				:placeholder="
					isBee
						? 'Find someone'
						: channel.users.length + ' user' + (channel.users.length === 1 ? '' : 's')
				"
				type="search"
				class="search"
				aria-label="Search among the user list"
				tabindex="-1"
				@input="setUserSearchInput"
				@keydown.up="navigateUserList($event, -1)"
				@keydown.down="navigateUserList($event, 1)"
				@keydown.page-up="navigateUserList($event, -10)"
				@keydown.page-down="navigateUserList($event, 10)"
				@keydown.enter="selectUser"
			/>
		</div>
		<div ref="names" class="names">
			<template v-if="isBee">
				<!-- Bee people list: rank groups A-Z, capped for big rooms -->
				<div
					v-for="group in beeShown"
					:key="group.key"
					:class="['bee-people-group', 'bee-rank-' + group.key]"
				>
					<div class="bee-people-label">
						<span v-if="group.symbol" :class="['bee-rk', 'bee-rk-' + group.key]">{{
							group.symbol
						}}</span
						>{{ group.label }} · {{ group.count }}
					</div>
					<BeeUserRow
						v-for="item in group.rows"
						:key="item.user.nick"
						:user="item.user"
						:highlight="item.html"
						:network="beeNetwork ? beeNetwork.uuid : ''"
						:chan="channel.id"
						:self="!!beeNetwork && item.user.nick === beeNetwork.nick"
						:active="item.user === activeUser"
						:open="item.user.nick === beeCardNick"
						@pick="beePick"
						@hover="hoverUser"
					/>
				</div>
				<button
					v-if="beeHidden > 0"
					ref="beeMore"
					type="button"
					class="bee-people-more"
					@click="beeShowMore"
				>
					+ {{ beeHidden }} more
				</button>
			</template>
			<template v-else>
				<div
					v-for="(users, mode) in groupedUsers"
					:key="mode"
					:class="['user-mode', getModeClass(String(mode))]"
					:data-count="users.length"
				>
					<template v-if="userSearchInput.length > 0">
						<!-- eslint-disable vue/no-v-text-v-html-on-component -->
						<Username
							v-for="user in users"
							:key="user.original.nick + '-search'"
							:on-hover="hoverUser"
							:active="user.original === activeUser"
							:user="user.original"
							v-html="user.string"
						/>
						<!-- eslint-enable -->
					</template>
					<template v-else>
						<Username
							v-for="user in users"
							:key="user.nick"
							:on-hover="hoverUser"
							:active="user === activeUser"
							:user="user"
						/>
					</template>
				</div>
			</template>
		</div>
		<BeeProfileCard
			v-if="isBee && beeCardUser && beeNetwork"
			:user="beeCardUser"
			:channel="channel"
			:network="beeNetwork"
			:anchor="beeCardTop"
			@close="beeCloseCard"
		/>
		<!-- phones: the dimmed strip of room beside the open list; a tap closes the list -->
		<div v-if="isBee" class="bee-people-scrim" aria-hidden="true" @click="beeClosePeople" />
	</aside>
</template>

<script lang="ts">
import {fuzzyFilterNicks, toSafeHighlight} from "../js/helpers/userSearchHighlight";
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
import type {UserInMessage} from "../../shared/types/msg";
import type {ClientChan, ClientUser} from "../js/types";
import Username from "./Username.vue";
import BeeUserRow from "./BeeUserRow.vue";
import BeeProfileCard from "./BeeProfileCard.vue";
import {useStore} from "../js/store";
import {beeGroupPeople, isBeeAway, useBeeTheme} from "../js/helpers/beeTheme";

// Bee people list: rows drawn at first, and how many more each "+ N more" adds
const BEE_PEOPLE_CAP = 150;
const BEE_PEOPLE_STEP = 200;

const modes = {
	"~": "owner",
	"&": "admin",
	"!": "admin",
	"@": "op",
	"%": "half-op",
	"+": "voice",
	"": "normal",
};

export default defineComponent({
	name: "ChatUserList",
	components: {
		Username,
		BeeUserRow,
		BeeProfileCard,
	},
	props: {
		channel: {type: Object as PropType<ClientChan>, required: true},
	},
	setup(props) {
		const store = useStore();
		const isBee = useBeeTheme();
		const userSearchInput = ref("");
		const activeUser = ref<UserInMessage | null>();
		const userlist = ref<HTMLDivElement>();
		const filteredUsers = computed(() => {
			if (!userSearchInput.value) {
				return;
			}

			return fuzzyFilterNicks(userSearchInput.value, props.channel.users);
		});

		const groupedUsers = computed(() => {
			const groups = {};

			if (userSearchInput.value && filteredUsers.value) {
				const result = filteredUsers.value;

				for (const user of result) {
					const mode: string = user.original.modes[0] || "";

					if (!groups[mode]) {
						groups[mode] = [];
					}

					// Prepend user mode to search result (escaped; copy so a re-run never escapes twice)
					groups[mode].push({...user, string: toSafeHighlight(user.string, mode)});
				}
			} else {
				for (const user of props.channel.users) {
					const mode = user.modes[0] || "";

					if (!groups[mode]) {
						groups[mode] = [user];
					} else {
						groups[mode].push(user);
					}
				}
			}

			return groups as {
				[mode: string]: (ClientUser & {
					original: UserInMessage;
					string: string;
				})[];
			};
		});

		// ---------- Bee people list ----------
		const names = ref<HTMLDivElement>();
		const beeMore = ref<HTMLButtonElement>();
		const beeLimit = ref(BEE_PEOPLE_CAP);
		const beeCardNick = ref<string | null>(null);
		const beeCardTop = ref(0);
		let beeObserver: IntersectionObserver | undefined;

		const beeNetwork = computed(() => store.getters.findChannel(props.channel.id)?.network);
		const beeHere = computed(
			() => props.channel.users.filter((user) => !isBeeAway(user)).length
		);

		const beeGroups = computed(() => {
			const items =
				userSearchInput.value && filteredUsers.value
					? filteredUsers.value.map((result) => ({
							user: result.original,
							html: toSafeHighlight(result.string),
					  }))
					: props.channel.users.map((user) => ({user, html: ""}));

			return beeGroupPeople(items, (item) => item.user);
		});

		// Everyone in list order (for the arrow keys), and the groups cut at the cap
		const beeOrder = computed(() =>
			beeGroups.value.flatMap((group) => group.users.map((item) => item.user))
		);

		const beeShown = computed(() => {
			let left = beeLimit.value;

			return beeGroups.value.flatMap((group) => {
				if (left <= 0) {
					return [];
				}

				const rows = group.users.slice(0, left);
				left -= group.users.length;
				return [{...group, count: group.users.length, rows}];
			});
		});

		const beeHidden = computed(() => Math.max(0, beeOrder.value.length - beeLimit.value));

		const beeShowMore = () => {
			beeLimit.value += BEE_PEOPLE_STEP;
		};

		const beeCardUser = computed(() =>
			beeCardNick.value
				? props.channel.users.find((user) => user.nick === beeCardNick.value)
				: undefined
		);

		const beeCloseCard = () => {
			beeCardNick.value = null;
		};

		const beeClosePeople = () => store.commit("userlistOpen", false);

		// Click on a row: open its profile card next to the list (click again to close)
		const beePick = (user: ClientUser, event: MouseEvent) => {
			if (beeCardNick.value === user.nick) {
				beeCloseCard();
				return;
			}

			const row = event.currentTarget as HTMLElement | null;
			const aside = userlist.value;

			beeCardTop.value =
				row && aside
					? Math.round(
							row.getBoundingClientRect().top - aside.getBoundingClientRect().top
					  )
					: 0;
			beeCardNick.value = user.nick;
		};

		// The card closes when its person leaves, and everything resets per room
		watch(beeCardUser, (user) => {
			if (!user && beeCardNick.value) {
				beeCloseCard();
			}
		});

		watch(
			() => props.channel.id,
			() => {
				beeLimit.value = BEE_PEOPLE_CAP;
				beeCloseCard();
			}
		);

		watch(userSearchInput, () => {
			beeLimit.value = BEE_PEOPLE_CAP;
		});

		// "+ N more" also opens by itself when scrolled into view
		watch(beeMore, (el, old) => {
			if (old) {
				beeObserver?.unobserve(old);
			}

			if (el) {
				beeObserver?.observe(el);
			}
		});

		onMounted(() => {
			if (typeof IntersectionObserver === "undefined") {
				return;
			}

			beeObserver = new IntersectionObserver(
				(entries) => {
					if (entries.some((entry) => entry.isIntersecting)) {
						beeShowMore();
					}
				},
				{root: names.value || null, rootMargin: "0px 0px 120px 0px"}
			);

			if (beeMore.value) {
				beeObserver.observe(beeMore.value);
			}
		});

		onBeforeUnmount(() => {
			beeObserver?.disconnect();
		});

		const setUserSearchInput = (e: Event) => {
			userSearchInput.value = (e.target as HTMLInputElement).value;
		};

		const getModeClass = (mode: string) => {
			return modes[mode] as typeof modes;
		};

		const selectUser = () => {
			// Simulate a click on the active user to open the context menu.
			// Coordinates are provided to position the menu correctly.
			if (!activeUser.value || !userlist.value) {
				return;
			}

			const el = userlist.value.querySelector(".active");

			if (!el) {
				return;
			}

			const rect = el.getBoundingClientRect();
			const ev = new MouseEvent("click", {
				view: window,
				bubbles: true,
				cancelable: true,
				clientX: rect.left,
				clientY: rect.top + rect.height,
			});
			el.dispatchEvent(ev);
		};

		const hoverUser = (user: UserInMessage) => {
			activeUser.value = user;
		};

		const removeHoverUser = () => {
			activeUser.value = null;
		};

		const scrollToActiveUser = () => {
			// Scroll the list if needed after the active class is applied
			void nextTick(() => {
				const el = userlist.value?.querySelector(".active");
				el?.scrollIntoView({block: "nearest", inline: "nearest"});
			});
		};

		const navigateUserList = (event: Event, direction: number) => {
			// Prevent propagation to stop global keybind handler from capturing pagedown/pageup
			// and redirecting it to the message list container for scrolling
			event.stopImmediatePropagation();
			event.preventDefault();

			let users = props.channel.users;

			// Only using filteredUsers when we have to avoids filtering when it's not needed
			if (isBee.value) {
				// Bee list: walk the rank groups in the order they are drawn
				users = beeOrder.value;
			} else if (userSearchInput.value && filteredUsers.value) {
				users = filteredUsers.value.map((result) => result.original);
			}

			// Bail out if there's no users to select
			if (!users.length) {
				activeUser.value = null;
				return;
			}

			// Draw more Bee rows when the arrow keys walk past the cap
			const reveal = () => {
				const index = isBee.value ? users.indexOf(activeUser.value as ClientUser) : -1;

				if (index >= beeLimit.value) {
					beeLimit.value = index + BEE_PEOPLE_STEP;
				}

				scrollToActiveUser();
			};

			const abort = () => {
				activeUser.value = direction ? users[0] : users[users.length - 1];
				reveal();
			};

			// If there's no active user select the first or last one depending on direction
			if (!activeUser.value) {
				abort();
				return;
			}

			let currentIndex = users.indexOf(activeUser.value as ClientUser);

			if (currentIndex === -1) {
				abort();
				return;
			}

			currentIndex += direction;

			// Wrap around the list if necessary. Normaly each loop iterates once at most,
			// but might iterate more often if pgup or pgdown are used in a very short user list
			while (currentIndex < 0) {
				currentIndex += users.length;
			}

			while (currentIndex > users.length - 1) {
				currentIndex -= users.length;
			}

			activeUser.value = users[currentIndex];
			reveal();
		};

		return {
			filteredUsers,
			groupedUsers,
			userSearchInput,
			activeUser,
			userlist,
			isBee,
			names,
			beeMore,
			beeNetwork,
			beeHere,
			beeShown,
			beeHidden,
			beeShowMore,
			beeCardNick,
			beeCardUser,
			beeCardTop,
			beePick,
			beeCloseCard,
			beeClosePeople,

			setUserSearchInput,
			getModeClass,
			selectUser,
			hoverUser,
			removeHoverUser,
			navigateUserList,
		};
	},
});
</script>
