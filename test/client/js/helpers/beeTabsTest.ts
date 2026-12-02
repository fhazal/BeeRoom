import {expect} from "vitest";
import {beeActiveTab, beeBadgeText, beeOtherUnread} from "../../../../client/js/helpers/beeTabs";

describe("beeTabs", function () {
	it("picks the tab from the open panels; rooms win over people", function () {
		expect(beeActiveTab(false, false)).to.equal("chat");
		expect(beeActiveTab(true, false)).to.equal("rooms");
		expect(beeActiveTab(false, true)).to.equal("people");
		expect(beeActiveTab(true, true)).to.equal("rooms");
	});

	it("counts unread in other rooms only and flags mentions", function () {
		const networks = [
			{
				channels: [
					{id: 9, type: "lobby", unread: 4, highlight: 1},
					{id: 1, unread: 5, highlight: 1},
					{id: 2, unread: 3},
					{id: 3},
				],
			},
			{channels: [{id: 4, unread: 2, highlight: 0}]},
		];
		expect(beeOtherUnread(networks, 1)).to.deep.equal({count: 5, mention: false});
		expect(beeOtherUnread(networks, 2)).to.deep.equal({count: 7, mention: true});
		expect(beeOtherUnread([], undefined)).to.deep.equal({count: 0, mention: false});
	});

	it("shows nothing for zero and caps the badge at 99+", function () {
		expect(beeBadgeText(0)).to.equal("");
		expect(beeBadgeText(7)).to.equal("7");
		expect(beeBadgeText(99)).to.equal("99");
		expect(beeBadgeText(100)).to.equal("99+");
	});
});
