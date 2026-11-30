import {expect} from "vitest";

import Chan from "../../server/models/chan";
import {beeApplyModes} from "../../server/plugins/beeModes";

// The Bee chat header shows a room's own modes as chips; bans and ranks are
// not room modes.
describe("BeeRoom channel modes", function () {
	const skip = "beIqaohv";

	it("builds the list from RPL_CHANNELMODEIS", function () {
		const modes = beeApplyModes(
			"",
			[{mode: "+n"}, {mode: "+t"}, {mode: "+k", param: "secret"}, {mode: "+l", param: "20"}],
			skip
		);

		expect(modes).to.equal("klnt");
	});

	it("adds and removes letters on MODE, ignoring bans and ranks", function () {
		const modes = beeApplyModes(
			"knt",
			[
				{mode: "+m"},
				{mode: "-k", param: "*"},
				{mode: "+o", param: "Kai"},
				{mode: "+b", param: "*!*@bad"},
			],
			skip
		);

		expect(modes).to.equal("mnt");
	});

	it("sends the modes, never the key, with the channel", function () {
		const chan = new Chan({name: "#hive", key: "secret"});
		chan.beeModes = "knt";

		expect(chan.getFilteredClone().beeModes).to.equal("knt");
		expect(chan.beeModes).to.not.include("secret");
	});
});
