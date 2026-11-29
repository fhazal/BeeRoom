export type SharedUser = {
	modes: string[];
	// Users in the channel have only one mode assigned
	mode: string;
	away: string;
	nick: string;
	lastMessage: number;
	// BeeRoom: from WHO on join; gone = away with no known reason
	gone?: boolean;
	account?: string;
	bot?: boolean;
	oper?: boolean;
};
